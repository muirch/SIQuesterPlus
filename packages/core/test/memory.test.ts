/**
 * Gate 4: a ~150 MB synthetic package saves with bounded memory — the archive
 * is never buffered as a whole (read side: lazy fs Blob; write side: streaming
 * entry-by-entry copy; hashing: incremental).
 */

import { createWriteStream, openAsBlob } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDocument, saveDocument, closeDocument, listFiles } from '../src/document/document.js';
import { sha256HexUpper, sha256StreamHexUpper } from '../src/document/hashes.js';
import { Sha256 } from '../src/document/sha256.js';
import { createPackage } from '../src/model/factory.js';
import { writeContentXml } from '../src/xml/writeContentXml.js';
import { SiqContainer } from '../src/zip/container.js';
import { writeZip, type SaveEntry } from '../src/zip/writer.js';

const MB = 1024 * 1024;
const VIDEO_SIZES = [75 * MB, 75 * MB];
const CHUNK_SIZE = MB;

/** Deterministic pseudo-random chunks (xorshift32) — no Math.random, no big buffers. */
function* chunksOf(totalBytes: number, seed: number): Generator<Uint8Array, undefined> {
  let state = seed >>> 0 || 1;

  for (let remaining = totalBytes; remaining > 0; remaining -= CHUNK_SIZE) {
    const chunk = new Uint8Array(Math.min(CHUNK_SIZE, remaining));

    for (let i = 0; i < chunk.length; i += 4) {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      chunk[i] = state & 0xff;
      if (i + 1 < chunk.length) chunk[i + 1] = (state >>> 8) & 0xff;
      if (i + 2 < chunk.length) chunk[i + 2] = (state >>> 16) & 0xff;
      if (i + 3 < chunk.length) chunk[i + 3] = (state >>> 24) & 0xff;
    }

    yield chunk;
  }
}

function streamOf(totalBytes: number, seed: number): ReadableStream<Uint8Array> {
  const generator = chunksOf(totalBytes, seed);

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const { done, value } = generator.next();

      if (done) {
        controller.close();
      } else {
        controller.enqueue(value);
      }
    },
  });
}

function fileWritable(path: string): WritableStream<Uint8Array> {
  return Writable.toWeb(createWriteStream(path)) as WritableStream<Uint8Array>;
}

describe('incremental SHA-256', () => {
  it('matches WebCrypto across sizes and chunkings', async () => {
    for (const size of [0, 1, 55, 56, 64, 65, 1000, 65536, 100000]) {
      const data = new Uint8Array(size);
      for (let i = 0; i < size; i++) data[i] = (i * 31 + 7) & 0xff;

      const expected = await sha256HexUpper(data);

      const wholeChunk = new Sha256().update(data).digestHexUpper();
      expect(wholeChunk, `size ${String(size)}`).toBe(expected);

      const sha = new Sha256();
      for (let i = 0; i < size; i += 7) sha.update(data.subarray(i, Math.min(i + 7, size)));
      expect(sha.digestHexUpper(), `size ${String(size)} chunked`).toBe(expected);
    }
  });

  it('hashes streams incrementally', async () => {
    const bytes = new TextEncoder().encode('abc');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.subarray(0, 1));
        controller.enqueue(bytes.subarray(1));
        controller.close();
      },
    });

    expect(await sha256StreamHexUpper(stream)).toBe(
      'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD',
    );
  });
});

describe('memory-bounded save (150 MB synthetic package)', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'siq-memory-'));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('saves without buffering the archive', async () => {
    const sourcePath = join(dir, 'big.siq');
    const targetPath = join(dir, 'big-saved.siq');

    // build the synthetic package on disk, streaming all the way
    const pkg = createPackage('Big synthetic package');
    pkg.id = '00000000-0000-0000-0000-000000000001';

    function* sourceEntries(): Generator<SaveEntry> {
      yield {
        name: 'content.xml',
        source: { kind: 'bytes', data: writeContentXml(pkg, new Map()) },
        store: false,
      };

      for (const [index, size] of VIDEO_SIZES.entries()) {
        yield {
          name: `Video/big-${String(index)}.mp4`,
          source: { kind: 'stream', data: streamOf(size, index + 1) },
          store: true,
        };
      }
    }

    await writeZip(fileWritable(sourcePath), sourceEntries());
    const totalSize = (await stat(sourcePath)).size;
    expect(totalSize).toBeGreaterThan(149 * MB);

    // open lazily from disk and measure only the save
    const doc = await openDocument(await openAsBlob(sourcePath));
    expect(listFiles(doc, 'Video')).toEqual(['big-0.mp4', 'big-1.mp4']);

    const baseline = process.memoryUsage().rss;
    let peak = baseline;
    const sampler = setInterval(() => {
      peak = Math.max(peak, process.memoryUsage().rss);
    }, 10);

    try {
      await saveDocument(doc, fileWritable(targetPath));
    } finally {
      clearInterval(sampler);
    }

    peak = Math.max(peak, process.memoryUsage().rss);
    const deltaMb = (peak - baseline) / MB;

    // the archive is ~150 MB; buffering it whole would need at least that
    expect(deltaMb, `RSS grew by ${deltaMb.toFixed(1)} MB`).toBeLessThan(100);

    // the save is correct: hashes were computed and media copied intact
    const saved = await SiqContainer.open(await openAsBlob(targetPath));
    expect(saved.entries.get('Video/big-0.mp4')?.uncompressedSize).toBe(VIDEO_SIZES[0]);
    expect(saved.entries.get('Video/big-0.mp4')?.compressionMethod).toBe(0);

    const reopened = await openDocument(await openAsBlob(targetPath));
    expect(reopened.fileHashes.size).toBe(2);
    expect(reopened.fileHashes.get('Video/big-0.mp4')).toMatch(/^[0-9A-F]{64}$/);

    await closeDocument(doc);
    await closeDocument(reopened);
    await saved.close();
  }, 180_000);
});
