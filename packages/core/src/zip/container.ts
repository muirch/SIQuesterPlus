/**
 * Read side of the .siq zip container (ADR-002: @zip.js/zip.js).
 *
 * Mirrors Containers/ZipSIPackageContainer.cs: entry names inside category
 * folders are `Uri.EscapeUriString`-escaped; a per-category map from logical
 * (unescaped) names to raw entry names is built up front from the central
 * directory, so a 150 MB package opens without touching media data.
 */

import { BlobReader, BlobWriter, ZipReader, type Entry, type FileEntry } from '@zip.js/zip.js';

import { escapeUriString, unescapeDataString } from './escape.js';

/** Metadata of one zip entry, exactly as stored (names stay escaped). */
export interface SiqEntryInfo {
  /** Raw zip entry name (escaped form). */
  entryName: string;
  uncompressedSize: number;
  /** Zip compression method: 0 = store, 8 = deflate. */
  compressionMethod: number;
  lastModDate: Date;
}

export const CONTENT_XML_ENTRY = 'content.xml';

export class SiqContainer {
  /** Raw entry name → metadata, in central-directory order. */
  readonly entries: ReadonlyMap<string, SiqEntryInfo>;
  /** Category (e.g. `Images`) → logical file name → raw entry name. */
  readonly categories: ReadonlyMap<string, ReadonlyMap<string, string>>;

  private constructor(
    private readonly reader: ZipReader<unknown>,
    private readonly fileEntries: Map<string, FileEntry>,
  ) {
    const entries = new Map<string, SiqEntryInfo>();
    const categories = new Map<string, Map<string, string>>();

    for (const entry of fileEntries.values()) {
      entries.set(entry.filename, {
        entryName: entry.filename,
        uncompressedSize: entry.uncompressedSize,
        compressionMethod: entry.compressionMethod,
        lastModDate: entry.lastModDate,
      });

      // ZipSIPackageContainer.cs:25-43 — map `Category/name` entries by
      // unescaped name; deeper paths keep the rest of the path in the name
      const slash = entry.filename.indexOf('/');

      if (slash > 0 && slash < entry.filename.length - 1) {
        const category = entry.filename.slice(0, slash);
        const name = unescapeDataString(entry.filename.slice(slash + 1));

        let categoryMap = categories.get(category);

        if (categoryMap === undefined) {
          categoryMap = new Map();
          categories.set(category, categoryMap);
        }

        categoryMap.set(name, entry.filename);
      }
    }

    this.entries = entries;
    this.categories = categories;
  }

  static async open(blob: Blob): Promise<SiqContainer> {
    const reader = new ZipReader(new BlobReader(blob));
    const fileEntries = new Map<string, FileEntry>();

    for (const entry of await reader.getEntries()) {
      if (isFileEntry(entry)) {
        fileEntries.set(entry.filename, entry);
      }
    }

    return new SiqContainer(reader, fileEntries);
  }

  hasEntry(entryName: string): boolean {
    return this.fileEntries.has(entryName);
  }

  /** Logical file names of one category, in entry order (DataCollection ctor). */
  listCategory(category: string): string[] {
    return [...(this.categories.get(category)?.keys() ?? [])];
  }

  /**
   * Resolves a media link to a raw entry name: first by logical name, then by
   * its escaped form (`SIDocument.TryGetMedia` dual lookup).
   */
  tryGetMediaEntryName(category: string, link: string): string | undefined {
    const categoryMap = this.categories.get(category);
    return categoryMap?.get(link) ?? categoryMap?.get(escapeUriString(link));
  }

  /** Reads a whole entry into memory (one entry at a time — never the archive). */
  async getEntryData(entryName: string): Promise<Blob> {
    const entry = this.fileEntries.get(entryName);

    if (entry === undefined) {
      throw new Error(`Zip entry not found: ${entryName}`);
    }

    return entry.getData(new BlobWriter());
  }

  /** Streams a whole entry into `writable` without buffering it. */
  async streamEntryData(entryName: string, writable: WritableStream<Uint8Array>): Promise<void> {
    const entry = this.fileEntries.get(entryName);

    if (entry === undefined) {
      throw new Error(`Zip entry not found: ${entryName}`);
    }

    await entry.getData(writable);
  }

  /** A ReadableStream over the entry data, for streaming copies. */
  readEntryStream(entryName: string): ReadableStream<Uint8Array> {
    const transform = new TransformStream<Uint8Array, Uint8Array>();

    // getData drives the writable side; failures surface on the readable side
    void this.streamEntryData(entryName, transform.writable).catch(async (error: unknown) => {
      await transform.writable.abort(error).catch(() => undefined);
    });

    return transform.readable;
  }

  async close(): Promise<void> {
    await this.reader.close();
  }
}

function isFileEntry(entry: Entry): entry is FileEntry {
  return !entry.directory;
}
