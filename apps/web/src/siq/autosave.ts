/**
 * Crash-recovery autosave (architecture.md "Autosave (web)"): IndexedDB keeps the
 * source `.siq` Blob (written once), the logical package model (rewritten on every
 * edit — small, no re-zip), and changed media blobs (rewritten only on media ops).
 * On reload the document is reassembled without ever buffering the whole archive.
 *
 * The model is persisted via IndexedDB's structured clone, which preserves the
 * Maps/Sets the model relies on — cheaper and lossless versus a content.xml round
 * trip, and it still never re-zips per keystroke.
 */
import {
  SiqContainer,
  type FileHashes,
  type SiqDocument,
  type SiqPackage,
} from '@siquesterplus/core';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

const DB_NAME = 'siq-editor';
const DB_VERSION = 1;
const KEY = 'current';

/** A persisted overlay file: fresh bytes, or a lazy copy of a source entry. */
interface MediaRecord {
  key: string;
  collection: string;
  name: string;
  blob: Blob | null;
  copyEntryName: string | null;
}

interface SessionRecord {
  name: string;
  fileName: string;
  hasSource: boolean;
  /** Whether the model had unsaved changes — only `true` surfaces recovery. */
  dirty: boolean;
  savedAt: number;
  package: SiqPackage;
  fileHashes: FileHashes;
  consumedEntries: string[];
  /** overlay.removed flattened: collection → removed logical names. */
  removed: Record<string, string[]>;
}

interface AutosaveDb extends DBSchema {
  session: { key: string; value: SessionRecord };
  // stored as raw bytes (IDB copies them regardless) — survives structured-clone
  // quirks and is wrapped back into a Blob on load
  source: { key: string; value: ArrayBuffer };
  media: { key: string; value: MediaRecord };
}

export interface AutosaveMeta {
  name: string;
  fileName: string;
  hasSource: boolean;
  dirty: boolean;
}

export interface RestoredAutosave {
  doc: SiqDocument;
  meta: AutosaveMeta;
  savedAt: number;
}

let dbPromise: Promise<IDBPDatabase<AutosaveDb>> | null = null;

function db(): Promise<IDBPDatabase<AutosaveDb>> {
  dbPromise ??= openDB<AutosaveDb>(DB_NAME, DB_VERSION, {
    upgrade(database) {
      database.createObjectStore('session');
      database.createObjectStore('source');
      database.createObjectStore('media', { keyPath: 'key' });
    },
  });
  return dbPromise;
}

// --- internal overlay shape (mirrors core's MediaOverlay, which is not exported) ---

type OverlayFile = { data: Blob } | { copyEntryName: string };

interface MediaOverlayShape {
  added: Map<string, Map<string, OverlayFile>>;
  removed: Map<string, Set<string>>;
}

function overlayOf(doc: SiqDocument): MediaOverlayShape {
  return doc.overlay as unknown as MediaOverlayShape;
}

// --- writes ---

/** Stores the original file bytes once (or clears them for a from-scratch doc). */
export async function saveSource(blob: Blob | null): Promise<void> {
  const database = await db();
  if (blob === null) {
    await database.delete('source', KEY);
  } else {
    await database.put('source', await blob.arrayBuffer(), KEY);
  }
}

/** Persists the logical model. Debounced by the caller; runs on every edit. */
export async function saveSession(doc: SiqDocument, meta: AutosaveMeta): Promise<void> {
  const overlay = overlayOf(doc);
  const removed: Record<string, string[]> = {};
  for (const [collection, names] of overlay.removed) {
    if (names.size > 0) {
      removed[collection] = [...names];
    }
  }

  const record: SessionRecord = {
    name: meta.name,
    fileName: meta.fileName,
    hasSource: meta.hasSource,
    dirty: meta.dirty,
    savedAt: Date.now(),
    package: doc.package,
    fileHashes: doc.fileHashes,
    consumedEntries: [...doc.consumedEntries],
    removed,
  };
  const database = await db();
  await database.put('session', record, KEY);
}

/** Rewrites the media store from the current overlay. Runs only on media ops. */
export async function saveMedia(doc: SiqDocument): Promise<void> {
  const overlay = overlayOf(doc);
  const database = await db();
  const tx = database.transaction('media', 'readwrite');
  await tx.store.clear();
  for (const [collection, files] of overlay.added) {
    for (const [name, file] of files) {
      const record: MediaRecord = {
        key: `${collection}/${name}`,
        collection,
        name,
        blob: 'data' in file ? file.data : null,
        copyEntryName: 'copyEntryName' in file ? file.copyEntryName : null,
      };
      await tx.store.put(record);
    }
  }
  await tx.done;
}

/** Drops the whole autosave (after an explicit user save, or on discard). */
export async function clearAutosave(): Promise<void> {
  const database = await db();
  const tx = database.transaction(['session', 'source', 'media'], 'readwrite');
  await Promise.all([
    tx.objectStore('session').clear(),
    tx.objectStore('source').clear(),
    tx.objectStore('media').clear(),
    tx.done,
  ]);
}

// --- read / reconstruct ---

export async function loadAutosave(): Promise<RestoredAutosave | null> {
  const database = await db();
  const session = await database.get('session', KEY);
  if (session === undefined) {
    return null;
  }

  const sourceBytes = session.hasSource ? ((await database.get('source', KEY)) ?? null) : null;
  const container = sourceBytes === null ? null : await SiqContainer.open(new Blob([sourceBytes]));

  const added = new Map<string, Map<string, OverlayFile>>();
  for (const record of await database.getAll('media')) {
    let files = added.get(record.collection);
    if (files === undefined) {
      files = new Map();
      added.set(record.collection, files);
    }
    const file: OverlayFile =
      record.blob !== null ? { data: record.blob } : { copyEntryName: record.copyEntryName ?? '' };
    files.set(record.name, file);
  }

  const removed = new Map<string, Set<string>>();
  for (const [collection, names] of Object.entries(session.removed)) {
    removed.set(collection, new Set(names));
  }

  const doc: SiqDocument = {
    package: session.package,
    fileHashes: session.fileHashes,
    container,
    overlay: { added, removed },
    consumedEntries: new Set(session.consumedEntries),
  };

  return {
    doc,
    meta: {
      name: session.name,
      fileName: session.fileName,
      hasSource: session.hasSource,
      dirty: session.dirty,
    },
    savedAt: session.savedAt,
  };
}
