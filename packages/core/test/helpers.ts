import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BlobReader, BlobWriter, ZipReader } from '@zip.js/zip.js';

export const FIXTURES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

export async function readFixture(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await readFile(join(FIXTURES_DIR, name)));
}

export async function readFixtureBlob(name: string): Promise<Blob> {
  return new Blob([await readFixture(name)]);
}

/** Extracts one entry from a zip archive (test-only; production code uses SiqContainer). */
export async function extractZipEntry(
  zipData: Uint8Array<ArrayBuffer>,
  entryName: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new ZipReader(new BlobReader(new Blob([zipData])));

  try {
    for (const entry of await reader.getEntries()) {
      if (entry.filename === entryName && !entry.directory) {
        const blob = await entry.getData(new BlobWriter());
        return new Uint8Array(await blob.arrayBuffer());
      }
    }
  } finally {
    await reader.close();
  }

  throw new Error(`Entry ${entryName} not found`);
}
