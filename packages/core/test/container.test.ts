import { describe, expect, it } from 'vitest';

import { escapeUriString } from '../src/zip/escape.js';
import { CONTENT_XML_ENTRY, SiqContainer } from '../src/zip/container.js';
import { writeZip, type SaveEntry } from '../src/zip/writer.js';
import { readFixtureBlob } from './helpers.js';

const CYRILLIC_NAME = 'файл с пробелами (1).jpg';

async function collectBlob(writeEntries: SaveEntry[]): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      chunks.push(chunk);
    },
  });

  await writeZip(writable, writeEntries);
  return new Blob(chunks as BlobPart[]);
}

describe('SiqContainer.open', () => {
  it('maps escaped entry names back to logical names (test.siq)', async () => {
    const container = await SiqContainer.open(await readFixtureBlob('test.siq'));

    expect(container.listCategory('Images')).toEqual([
      '[alliance]  King of Baking Kim Tak Goo E17-0-47-21-574.jpg',
    ]);
    expect(container.listCategory('Video')).toEqual(['videoplayback (8)_2 (1).mp4']);

    expect(
      container.tryGetMediaEntryName(
        'Images',
        '[alliance]  King of Baking Kim Tak Goo E17-0-47-21-574.jpg',
      ),
    ).toBe('Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg');

    expect(container.hasEntry(CONTENT_XML_ENTRY)).toBe(true);
    expect(container.hasEntry('[Content_Types].xml')).toBe(true);
    expect(container.hasEntry('Texts/authors.xml')).toBe(true);

    await container.close();
  });

  it('exposes compression method and sizes from the central directory', async () => {
    const container = await SiqContainer.open(await readFixtureBlob('SIGameTestNew.siq'));

    expect(container.entries.get('content.xml')?.compressionMethod).toBe(8);
    expect(container.entries.get('quality.marker')?.uncompressedSize).toBe(0);
    expect(container.entries.get('Images/answer.png')?.compressionMethod).toBe(0);

    await container.close();
  });

  it('reads entry data lazily and consistently across APIs', async () => {
    const container = await SiqContainer.open(await readFixtureBlob('SIGameTestNew.siq'));

    const blob = await container.getEntryData('Html/test.html');
    expect(blob.size).toBe(484);

    const chunks: Uint8Array[] = [];
    await container.streamEntryData(
      'Html/test.html',
      new WritableStream({
        write(c: Uint8Array) {
          chunks.push(c);
        },
      }),
    );
    const streamed = new Blob(chunks as BlobPart[]);
    expect(await streamed.text()).toBe(await blob.text());

    await expect(container.getEntryData('Nope/missing.bin')).rejects.toThrow(/not found/);
    await container.close();
  });
});

describe('dual media lookup (SIDocument.TryGetMedia)', () => {
  it('falls back to the escaped link for double-escaped entries', async () => {
    // an entry whose stored name is the *escaped* logical name kept literally
    const doubleEscaped = `Images/${escapeUriString(escapeUriString('a b.jpg'))}`;
    const blob = await collectBlob([
      { name: doubleEscaped, source: { kind: 'bytes', data: new Uint8Array([1]) }, store: true },
    ]);

    const container = await SiqContainer.open(blob);
    // raw lookup misses ('a b.jpg' is not a logical name), escaped lookup hits
    expect(container.tryGetMediaEntryName('Images', 'a b.jpg')).toBe(doubleEscaped);
    expect(container.tryGetMediaEntryName('Images', 'missing.jpg')).toBeUndefined();
    await container.close();
  });

  it('finds raw UTF-8 entry names written by third-party tools', async () => {
    const blob = await collectBlob([
      {
        name: `Images/${CYRILLIC_NAME}`,
        source: { kind: 'bytes', data: new Uint8Array([2]) },
        store: true,
      },
    ]);

    const container = await SiqContainer.open(blob);
    expect(container.tryGetMediaEntryName('Images', CYRILLIC_NAME)).toBe(`Images/${CYRILLIC_NAME}`);
    await container.close();
  });
});

describe('writeZip', () => {
  it('stores vs deflates per entry and preserves copied bytes and names', async () => {
    const source = await SiqContainer.open(await readFixtureBlob('test.siq'));
    const escapedImage =
      'Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg';

    const text = new TextEncoder().encode('hello hello hello hello hello hello');
    const blob = await collectBlob([
      { name: 'content.xml', source: { kind: 'bytes', data: text }, store: false },
      { name: 'quality.marker', source: { kind: 'bytes', data: new Uint8Array(0) }, store: true },
      {
        name: escapedImage,
        source: { kind: 'copy', container: source, entryName: escapedImage },
        store: true,
        lastModDate: source.entries.get(escapedImage)!.lastModDate,
      },
      {
        name: '[Content_Types].xml',
        source: { kind: 'copy', container: source, entryName: '[Content_Types].xml' },
        store: false,
      },
    ]);

    const reopened = await SiqContainer.open(blob);

    expect([...reopened.entries.keys()]).toEqual([
      'content.xml',
      'quality.marker',
      escapedImage,
      '[Content_Types].xml',
    ]);
    expect(reopened.entries.get('content.xml')?.compressionMethod).toBe(8);
    expect(reopened.entries.get(escapedImage)?.compressionMethod).toBe(0);
    expect(reopened.entries.get(escapedImage)?.lastModDate.getFullYear()).toBe(
      source.entries.get(escapedImage)?.lastModDate.getFullYear(),
    );

    const copied = await reopened.getEntryData('[Content_Types].xml');
    const original = await source.getEntryData('[Content_Types].xml');
    expect(await copied.text()).toBe(await original.text());

    await reopened.close();
    await source.close();
  });

  it('writes streaming sources', async () => {
    const data = new TextEncoder().encode('streamed payload');
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(data.slice(0, 8));
        controller.enqueue(data.slice(8));
        controller.close();
      },
    });

    const blob = await collectBlob([
      { name: 'Audio/a.mp3', source: { kind: 'stream', data: stream }, store: true },
      {
        name: 'Html/x.html',
        source: { kind: 'blob', data: new Blob(['<html />']) },
        store: false,
      },
    ]);

    const container = await SiqContainer.open(blob);
    expect(await (await container.getEntryData('Audio/a.mp3')).text()).toBe('streamed payload');
    expect(await (await container.getEntryData('Html/x.html')).text()).toBe('<html />');
    expect(container.listCategory('Audio')).toEqual(['a.mp3']);
    await container.close();
  });
});

describe('SiqContainer.readEntryStream', () => {
  it('streams an entry and errors the readable side for a missing entry', async () => {
    const blob = await collectBlob([
      { name: 'Html/x.html', source: { kind: 'blob', data: new Blob(['<html />']) }, store: false },
    ]);
    const container = await SiqContainer.open(blob);

    // happy path: consume the whole ReadableStream
    expect(await new Response(container.readEntryStream('Html/x.html')).text()).toBe('<html />');

    // failure path: a missing entry aborts the readable (runs the stream's
    // inline error handler)
    await expect(
      new Response(container.readEntryStream('Html/missing.html')).text(),
    ).rejects.toThrow(/not found/);

    await container.close();
  });
});
