import { createHash } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { BlobReader, BlobWriter, ZipReader } from '@zip.js/zip.js';
import { describe, expect, it } from 'vitest';

import { MANIFEST_FILE } from '../src/lib/unpackLayout.js';
import { fixturePath, run, withTempDir } from './helpers.js';

interface EntrySnapshot {
  /** entry name → sha-256 of its uncompressed bytes. */
  hashes: Map<string, string>;
  contentXml: Uint8Array;
}

/** Entry names and content hashes of an archive (order-independent oracle). */
async function snapshotArchive(path: string): Promise<EntrySnapshot> {
  const reader = new ZipReader(new BlobReader(await openAsBlob(path)));
  const hashes = new Map<string, string>();
  let contentXml = new Uint8Array(0);

  try {
    for (const entry of await reader.getEntries()) {
      if (entry.directory) {
        continue;
      }

      const blob = await entry.getData(new BlobWriter());
      const data = new Uint8Array(await blob.arrayBuffer());
      hashes.set(entry.filename, createHash('sha256').update(data).digest('hex'));

      if (entry.filename === 'content.xml') {
        contentXml = data;
      }
    }
  } finally {
    await reader.close();
  }

  return { hashes, contentXml };
}

describe('siq unpack → pack round-trip', () => {
  for (const fixture of ['SIGameTestNew.siq', 'test.siq', 'SIGameTest.siq']) {
    it(`is byte-stable for ${fixture}`, async () => {
      await withTempDir(async (dir) => {
        const unpacked = join(dir, 'unpacked');
        const repacked = join(dir, 'repacked.siq');

        const unpack = await run(['unpack', fixturePath(fixture), unpacked]);
        expect(unpack.stderr).toBe('');
        expect(unpack.code).toBe(0);

        const pack = await run(['pack', unpacked, repacked]);
        expect(pack.stderr).toBe('');
        expect(pack.code).toBe(0);

        const original = await snapshotArchive(fixturePath(fixture));
        const rebuilt = await snapshotArchive(repacked);

        // content.xml byte-stable
        expect(Buffer.from(rebuilt.contentXml).equals(Buffer.from(original.contentXml))).toBe(true);
        // entry names identical, media bytes identical
        expect([...rebuilt.hashes.keys()].sort()).toEqual([...original.hashes.keys()].sort());

        for (const [name, hash] of original.hashes) {
          expect(rebuilt.hashes.get(name), name).toBe(hash);
        }
      });
    });
  }

  it('unpacks media under logical (unescaped) names', async () => {
    await withTempDir(async (dir) => {
      const unpacked = join(dir, 'unpacked');
      await run(['unpack', fixturePath('test.siq'), unpacked]);

      // raw zip names are escaped: Video/videoplayback%20(8)_2%20(1).mp4,
      // Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20…jpg
      await stat(join(unpacked, 'Video', 'videoplayback (8)_2 (1).mp4'));
      await stat(
        join(unpacked, 'Images', '[alliance]  King of Baking Kim Tak Goo E17-0-47-21-574.jpg'),
      );

      // legacy entries are preserved verbatim, not merged or dropped
      expect((await stat(join(unpacked, 'Texts', 'authors.xml'))).size).toBeGreaterThan(0);
      expect((await stat(join(unpacked, '[Content_Types].xml'))).size).toBeGreaterThan(0);

      // canonical names need no manifest
      await expect(stat(join(unpacked, MANIFEST_FILE))).rejects.toThrow();
    });
  });

  it('writes a pretty copy with --pretty that pack ignores', async () => {
    await withTempDir(async (dir) => {
      const unpacked = join(dir, 'unpacked');
      await run(['unpack', fixturePath('SIGameTestNew.siq'), unpacked, '--pretty']);

      const pretty = await readFile(join(unpacked, 'content.pretty.xml'), 'utf8');
      expect(pretty).toContain('\n  <');

      const repacked = join(dir, 'repacked.siq');
      await run(['pack', unpacked, repacked]);
      const rebuilt = await snapshotArchive(repacked);
      expect(rebuilt.hashes.has('content.pretty.xml')).toBe(false);
    });
  });

  it('round-trips non-canonical raw entry names via the manifest', async () => {
    await withTempDir(async (dir) => {
      // build an archive with a raw cyrillic (unescaped) media entry name,
      // as third-party tools produce them
      const { ZipWriter } = await import('@zip.js/zip.js');
      const chunks: BlobPart[] = [];
      const writable = new WritableStream<Uint8Array>({
        write(chunk) {
          chunks.push(chunk as Uint8Array<ArrayBuffer>);
        },
      });
      const writer = new ZipWriter(writable);
      const xml = new Blob(['<?xml version="1.0"?><package />']);
      await writer.add('content.xml', xml.stream());
      await writer.add('Images/файл с пробелом.jpg', new Blob(['fake-jpeg']).stream(), {
        level: 0,
      });
      await writer.close();

      const source = join(dir, 'raw.siq');
      await writeFile(source, Buffer.concat(chunks.map((c) => Buffer.from(c as Uint8Array))));

      const unpacked = join(dir, 'unpacked');
      const repacked = join(dir, 'repacked.siq');
      expect((await run(['unpack', source, unpacked])).code).toBe(0);

      // logical name on disk, raw name recorded
      expect((await stat(join(unpacked, 'Images', 'файл с пробелом.jpg'))).size).toBe(9);
      const manifest = JSON.parse(await readFile(join(unpacked, MANIFEST_FILE), 'utf8')) as {
        rawNames: Record<string, string>;
      };
      expect(manifest.rawNames['Images/файл с пробелом.jpg']).toBe('Images/файл с пробелом.jpg');

      expect((await run(['pack', unpacked, repacked])).code).toBe(0);
      const rebuilt = await snapshotArchive(repacked);
      expect(rebuilt.hashes.has('Images/файл с пробелом.jpg')).toBe(true);
    });
  });

  it('pack refuses a folder without content.xml', async () => {
    await withTempDir(async (dir) => {
      const result = await run(['pack', dir, join(dir, 'out.siq')]);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain('content.xml');
    });
  });
});
