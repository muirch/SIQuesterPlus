/**
 * Write side of the .siq zip container.
 *
 * Entries are written strictly one at a time, each streamed from its source —
 * O(one entry) memory, never the whole archive (architecture.md memory rule).
 * Compression mirrors ZipSIPackageContainer.cs: media entries are stored
 * (`level: 0`), root streams are deflated; copied entries keep their original
 * method and timestamp byte-for-byte at the content level.
 */

import { ZipWriter } from '@zip.js/zip.js';

import type { SiqContainer } from './container.js';

export const ZIP_METHOD_STORE = 0;

/** The data source of one entry to write. */
export type SaveEntrySource =
  | { kind: 'bytes'; data: Uint8Array }
  | { kind: 'blob'; data: Blob }
  | { kind: 'stream'; data: ReadableStream<Uint8Array> }
  | { kind: 'copy'; container: SiqContainer; entryName: string };

export interface SaveEntry {
  /** Raw zip entry name (already escaped where applicable). */
  name: string;
  source: SaveEntrySource;
  /** True → stored without compression (`level: 0`); false → deflate. */
  store: boolean;
  lastModDate?: Date;
}

/** Writes a zip archive entry-by-entry into `writable`. */
export async function writeZip(
  writable: WritableStream<Uint8Array>,
  entries: AsyncIterable<SaveEntry> | Iterable<SaveEntry>,
): Promise<void> {
  const zipWriter = new ZipWriter(writable, { keepOrder: true });

  try {
    for await (const entry of entries) {
      const options: { level?: number; lastModDate?: Date } = {};
      if (entry.store) options.level = 0;
      if (entry.lastModDate !== undefined) options.lastModDate = entry.lastModDate;

      switch (entry.source.kind) {
        case 'bytes':
          await zipWriter.add(entry.name, toStream(entry.source.data), options);
          break;
        case 'blob':
          await zipWriter.add(entry.name, entry.source.data.stream(), options);
          break;
        case 'stream':
          await zipWriter.add(entry.name, entry.source.data, options);
          break;
        case 'copy':
          await zipWriter.add(
            entry.name,
            entry.source.container.readEntryStream(entry.source.entryName),
            options,
          );
          break;
      }
    }
  } finally {
    await zipWriter.close();
  }
}

function toStream(data: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data);
      controller.close();
    },
  });
}
