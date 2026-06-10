/**
 * The document layer: a package model bound to its zip container, with pending
 * media mutations applied on save (SIDocument.cs as plain data + functions,
 * ADR-007). Saving streams entry-by-entry — never the whole archive.
 */

import { CollectionNames } from '../model/constants.js';
import { QUALITY_MARKER_ENTRY } from '../model/limits.js';
import { createPackage } from '../model/factory.js';
import type { FileHashes, SiqPackage } from '../model/types.js';
import { mergeTextsIntoGlobal } from '../upgrade/upgradePackage.js';
import { readContentXml } from '../xml/readContentXml.js';
import { readAuthorsXml, readSourcesXml } from '../xml/readTextsXml.js';
import { writeContentXml } from '../xml/writeContentXml.js';
import { CONTENT_XML_ENTRY, SiqContainer } from '../zip/container.js';
import { escapeUriString } from '../zip/escape.js';
import { writeZip, ZIP_METHOD_STORE, type SaveEntry } from '../zip/writer.js';
import { fileHashKey, sha256HexUpper, sha256StreamHexUpper } from './hashes.js';

/** The four media collections (CollectionNames.cs, sans `Texts`). */
export const MEDIA_COLLECTIONS = [
  CollectionNames.Images,
  CollectionNames.Audio,
  CollectionNames.Video,
  CollectionNames.Html,
] as const;

export type MediaCollection = (typeof MEDIA_COLLECTIONS)[number];

/** A pending media file: fresh data, or a lazy copy of a source entry (rename). */
type OverlayFile = { data: Blob | Uint8Array } | { copyEntryName: string };

interface MediaOverlay {
  /** category → logical name → pending file, in add order. */
  added: Map<string, Map<string, OverlayFile>>;
  /** category → logical names removed (or renamed away) from the source. */
  removed: Map<string, Set<string>>;
}

export interface SiqDocument {
  package: SiqPackage;
  /** Media hashes keyed `Collection/fileName`; recomputed for missing files on save. */
  fileHashes: FileHashes;
  /** The source container; null for documents created from scratch. */
  container: SiqContainer | null;
  /** Pending media mutations, applied on save. */
  readonly overlay: MediaOverlay;
  /** Source entries consumed at open (legacy Texts/), not copied on save. */
  readonly consumedEntries: Set<string>;
}

function emptyOverlay(): MediaOverlay {
  return { added: new Map(), removed: new Map() };
}

/** Creates a new in-memory document (SIDocument.Create). */
export function createDocument(name: string, author: string): SiqDocument {
  return {
    package: createPackage(name, author),
    fileHashes: new Map(),
    container: null,
    overlay: emptyOverlay(),
    consumedEntries: new Set(),
  };
}

/**
 * Opens a `.siq` package (SIDocument.Load): parses content.xml (~50 KB) only,
 * merges legacy `Texts/` lists into `<global>`, detects `quality.marker`.
 * Media stays in the container until requested.
 */
export async function openDocument(blob: Blob): Promise<SiqDocument> {
  const container = await SiqContainer.open(blob);

  let pkg: SiqPackage;
  let fileHashes: FileHashes;

  if (container.hasEntry(CONTENT_XML_ENTRY)) {
    const contentXml = await container.getEntryData(CONTENT_XML_ENTRY);
    const result = readContentXml(new Uint8Array(await contentXml.arrayBuffer()));
    pkg = result.package;
    fileHashes = result.fileHashes;
  } else {
    pkg = createPackage();
    fileHashes = new Map();
  }

  const doc: SiqDocument = {
    package: pkg,
    fileHashes,
    container,
    overlay: emptyOverlay(),
    consumedEntries: new Set(),
  };

  // legacy Texts/ lists are merged into <global> (SIDocument.Upgrade) and the
  // consumed entries dropped on save — copying them back would re-merge (and
  // duplicate) the same data on every load
  await mergeLegacyTexts(doc, container);

  if (container.hasEntry(QUALITY_MARKER_ENTRY)) {
    pkg.hasQualityControl = true;
  }

  return doc;
}

async function mergeLegacyTexts(doc: SiqDocument, container: SiqContainer): Promise<void> {
  const authorsEntry = container.tryGetMediaEntryName(CollectionNames.Texts, 'authors.xml');
  const sourcesEntry = container.tryGetMediaEntryName(CollectionNames.Texts, 'sources.xml');

  const authors =
    authorsEntry === undefined
      ? []
      : readAuthorsXml(
          new Uint8Array(await (await container.getEntryData(authorsEntry)).arrayBuffer()),
        );

  const sources =
    sourcesEntry === undefined
      ? []
      : readSourcesXml(
          new Uint8Array(await (await container.getEntryData(sourcesEntry)).arrayBuffer()),
        );

  if (authors.length > 0 || sources.length > 0) {
    mergeTextsIntoGlobal(doc.package, authors, sources);
  }

  if (authorsEntry !== undefined) doc.consumedEntries.add(authorsEntry);
  if (sourcesEntry !== undefined) doc.consumedEntries.add(sourcesEntry);
}

export async function closeDocument(doc: SiqDocument): Promise<void> {
  await doc.container?.close();
}

// --- media collections (DataCollection.cs ports over the overlay) ---

/** Logical file names of a collection: source order, then pending additions. */
export function listFiles(doc: SiqDocument, collection: MediaCollection): string[] {
  const removed = doc.overlay.removed.get(collection);
  const names = (doc.container?.listCategory(collection) ?? []).filter(
    (name) => removed?.has(name) !== true,
  );

  for (const name of doc.overlay.added.get(collection)?.keys() ?? []) {
    if (!names.includes(name)) {
      names.push(name);
    }
  }

  return names;
}

/** Resolves a file to its data (overlay first, then the container's dual lookup). */
export async function getFile(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
): Promise<Blob | null> {
  const pending = doc.overlay.added.get(collection)?.get(name);

  if (pending !== undefined) {
    return resolveOverlayBlob(doc, pending);
  }

  if (doc.overlay.removed.get(collection)?.has(name) === true || doc.container === null) {
    return null;
  }

  const entryName = doc.container.tryGetMediaEntryName(collection, name);
  return entryName === undefined ? null : doc.container.getEntryData(entryName);
}

async function resolveOverlayBlob(doc: SiqDocument, file: OverlayFile): Promise<Blob> {
  if ('data' in file) {
    return file.data instanceof Blob ? file.data : new Blob([toArrayBufferView(file.data)]);
  }

  if (doc.container === null) {
    throw new Error('Overlay copy without a source container');
  }

  return doc.container.getEntryData(file.copyEntryName);
}

/** Adds or replaces a file; its hash is invalidated (DataCollection.AddFileAsync). */
export function addFile(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
  data: Blob | Uint8Array,
): void {
  let categoryAdds = doc.overlay.added.get(collection);

  if (categoryAdds === undefined) {
    categoryAdds = new Map();
    doc.overlay.added.set(collection, categoryAdds);
  }

  categoryAdds.set(name, { data });
  doc.fileHashes.delete(fileHashKey(collection, name));
}

/** Removes a file and its hash (DataCollection.RemoveFile). */
export function removeFile(doc: SiqDocument, collection: MediaCollection, name: string): void {
  doc.overlay.added.get(collection)?.delete(name);

  if (doc.container?.tryGetMediaEntryName(collection, name) !== undefined) {
    let removed = doc.overlay.removed.get(collection);

    if (removed === undefined) {
      removed = new Set();
      doc.overlay.removed.set(collection, removed);
    }

    removed.add(name);
  }

  doc.fileHashes.delete(fileHashKey(collection, name));
}

/** Renames a file, moving its hash (DataCollection.RenameFileAsync + RenameFileHash). */
export function renameFile(
  doc: SiqDocument,
  collection: MediaCollection,
  oldName: string,
  newName: string,
): void {
  const pending = doc.overlay.added.get(collection)?.get(oldName);
  let file: OverlayFile;

  if (pending !== undefined) {
    file = pending;
  } else {
    const entryName = doc.container?.tryGetMediaEntryName(collection, oldName);

    if (entryName === undefined) {
      throw new Error(`Cannot rename file ${oldName}: file does not exist`);
    }

    file = { copyEntryName: entryName };
  }

  removeFileKeepHash(doc, collection, oldName);

  let categoryAdds = doc.overlay.added.get(collection);

  if (categoryAdds === undefined) {
    categoryAdds = new Map();
    doc.overlay.added.set(collection, categoryAdds);
  }

  categoryAdds.set(newName, file);

  const hash = doc.fileHashes.get(fileHashKey(collection, oldName));

  if (hash !== undefined) {
    doc.fileHashes.delete(fileHashKey(collection, oldName));
    doc.fileHashes.set(fileHashKey(collection, newName), hash);
  }
}

function removeFileKeepHash(doc: SiqDocument, collection: MediaCollection, name: string): void {
  doc.overlay.added.get(collection)?.delete(name);

  if (doc.container?.tryGetMediaEntryName(collection, name) !== undefined) {
    let removed = doc.overlay.removed.get(collection);

    if (removed === undefined) {
      removed = new Set();
      doc.overlay.removed.set(collection, removed);
    }

    removed.add(name);
  }
}

/** True when the file exists (pending or in the source, dual lookup included). */
export function hasMediaFile(doc: SiqDocument, collection: MediaCollection, name: string): boolean {
  if (doc.overlay.added.get(collection)?.has(name) === true) {
    return true;
  }

  if (doc.overlay.removed.get(collection)?.has(name) === true) {
    return false;
  }

  return doc.container?.tryGetMediaEntryName(collection, name) !== undefined;
}

/** Uncompressed size of a file in bytes; undefined when unknown/missing. */
export function mediaFileSize(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
): number | undefined {
  const pending = doc.overlay.added.get(collection)?.get(name);

  if (pending !== undefined) {
    if ('data' in pending) {
      return pending.data instanceof Blob ? pending.data.size : pending.data.byteLength;
    }

    return doc.container?.entries.get(pending.copyEntryName)?.uncompressedSize;
  }

  if (doc.overlay.removed.get(collection)?.has(name) === true || doc.container === null) {
    return undefined;
  }

  const entryName = doc.container.tryGetMediaEntryName(collection, name);
  return entryName === undefined
    ? undefined
    : doc.container.entries.get(entryName)?.uncompressedSize;
}

/** Lowercased extension including the dot, or `''` (quality whitelist format). */
export function getFileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? '' : name.slice(dot).toLowerCase();
}

// --- save ---

/**
 * Computes hashes for files that miss one and drops hashes of files that no
 * longer exist (SIDocument.EnsureFileHashes). One file in memory at a time.
 */
export async function ensureFileHashes(doc: SiqDocument): Promise<void> {
  const existing = new Set<string>();

  for (const collection of MEDIA_COLLECTIONS) {
    for (const name of listFiles(doc, collection)) {
      const key = fileHashKey(collection, name);
      existing.add(key);

      if (doc.fileHashes.has(key)) {
        continue;
      }

      const hash = await computeFileHash(doc, collection, name);

      if (hash !== undefined) {
        doc.fileHashes.set(key, hash);
      }
    }
  }

  for (const key of [...doc.fileHashes.keys()]) {
    if (!existing.has(key)) {
      doc.fileHashes.delete(key);
    }
  }
}

/** Hashes one file, streaming container entries instead of buffering them. */
async function computeFileHash(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
): Promise<string | undefined> {
  const pending = doc.overlay.added.get(collection)?.get(name);

  if (pending !== undefined) {
    if ('data' in pending) {
      return sha256HexUpper(pending.data);
    }

    return doc.container === null
      ? undefined
      : sha256StreamHexUpper(doc.container.readEntryStream(pending.copyEntryName));
  }

  if (doc.overlay.removed.get(collection)?.has(name) === true || doc.container === null) {
    return undefined;
  }

  const entryName = doc.container.tryGetMediaEntryName(collection, name);
  return entryName === undefined
    ? undefined
    : sha256StreamHexUpper(doc.container.readEntryStream(entryName));
}

/**
 * Saves the document into `writable` (SIDocument.SaveCore): fresh content.xml
 * (deflate), `quality.marker` per flag, new media stored uncompressed under
 * escaped names, untouched source entries copied with their original method.
 */
export async function saveDocument(
  doc: SiqDocument,
  writable: WritableStream<Uint8Array>,
): Promise<void> {
  await ensureFileHashes(doc);
  const contentXml = writeContentXml(doc.package, doc.fileHashes);
  await writeZip(writable, saveEntries(doc, contentXml));
}

/** Collects the saved archive into a Blob (browser download / small packages). */
export async function saveDocumentToBlob(doc: SiqDocument): Promise<Blob> {
  const chunks: BlobPart[] = [];
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      chunks.push(toArrayBufferView(chunk));
    },
  });

  await saveDocument(doc, writable);
  return new Blob(chunks);
}

function* saveEntries(doc: SiqDocument, contentXml: Uint8Array): Generator<SaveEntry> {
  yield { name: CONTENT_XML_ENTRY, source: { kind: 'bytes', data: contentXml }, store: false };

  if (doc.package.hasQualityControl) {
    yield {
      name: QUALITY_MARKER_ENTRY,
      source: { kind: 'bytes', data: new Uint8Array(0) },
      store: true,
    };
  }

  const container = doc.container;

  if (container !== null) {
    for (const entry of container.entries.values()) {
      if (
        entry.entryName === CONTENT_XML_ENTRY ||
        entry.entryName === QUALITY_MARKER_ENTRY ||
        doc.consumedEntries.has(entry.entryName) ||
        isSupersededMediaEntry(doc, entry.entryName)
      ) {
        continue;
      }

      yield {
        name: entry.entryName,
        source: { kind: 'copy', container, entryName: entry.entryName },
        store: entry.compressionMethod === ZIP_METHOD_STORE,
        lastModDate: entry.lastModDate,
      };
    }
  }

  for (const [collection, files] of doc.overlay.added) {
    for (const [name, file] of files) {
      yield {
        // ZipSIPackageContainer.CreateStream: escaped name, no compression
        name: `${collection}/${escapeUriString(name)}`,
        source:
          'data' in file
            ? file.data instanceof Blob
              ? { kind: 'blob', data: file.data }
              : { kind: 'bytes', data: file.data }
            : { kind: 'copy', container: requireContainer(doc), entryName: file.copyEntryName },
        store: true,
      };
    }
  }
}

/** A source media entry is dropped when its logical name was removed or replaced. */
function isSupersededMediaEntry(doc: SiqDocument, entryName: string): boolean {
  const container = doc.container;

  if (container === null) {
    return false;
  }

  for (const [category, categoryMap] of container.categories) {
    for (const [logicalName, rawName] of categoryMap) {
      if (rawName !== entryName) {
        continue;
      }

      return (
        doc.overlay.removed.get(category)?.has(logicalName) === true ||
        doc.overlay.added.get(category)?.has(logicalName) === true
      );
    }
  }

  return false;
}

function requireContainer(doc: SiqDocument): SiqContainer {
  if (doc.container === null) {
    throw new Error('Overlay copy without a source container');
  }

  return doc.container;
}

function toArrayBufferView(data: Uint8Array): Uint8Array<ArrayBuffer> {
  return data as Uint8Array<ArrayBuffer>;
}
