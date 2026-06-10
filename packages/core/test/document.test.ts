import { describe, expect, it } from 'vitest';

import {
  addFile,
  closeDocument,
  createDocument,
  ensureFileHashes,
  getFile,
  listFiles,
  openDocument,
  removeFile,
  renameFile,
  saveDocumentToBlob,
} from '../src/document/document.js';
import { sha256HexUpper } from '../src/document/hashes.js';
import { readFixtureBlob } from './helpers.js';

const SIQ_FIXTURES = ['SIGameTestNew.siq', 'SIGameTest.siq', 'test.siq'];

describe('sha256HexUpper', () => {
  it('matches the .NET Convert.ToHexString format', async () => {
    // SHA-256 of "abc", a standard test vector
    expect(await sha256HexUpper(new TextEncoder().encode('abc'))).toBe(
      'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD',
    );
    expect(await sha256HexUpper(new Blob(['abc']))).toBe(
      'BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD',
    );
  });
});

describe('createDocument', () => {
  it('mirrors SIDocument.Create defaults', () => {
    const doc = createDocument('Pack', 'Author');

    expect(doc.package.name).toBe('Pack');
    expect(doc.package.info.authors).toEqual(['Author']);
    expect(doc.package.id).not.toBe('');
    expect(doc.container).toBeNull();
  });

  it('saves a fresh document that reopens identically', async () => {
    const doc = createDocument('Pack', 'Author');
    addFile(doc, 'Images', 'logo.png', new Uint8Array([1, 2, 3]));
    doc.package.logo = '@logo.png';

    const reopened = await openDocument(await saveDocumentToBlob(doc));

    expect(reopened.package.name).toBe('Pack');
    expect(reopened.package.logo).toBe('@logo.png');
    expect(listFiles(reopened, 'Images')).toEqual(['logo.png']);
    expect(reopened.fileHashes.get('Images/logo.png')).toBe(
      await sha256HexUpper(new Uint8Array([1, 2, 3])),
    );
    await closeDocument(reopened);
  });
});

describe.each(SIQ_FIXTURES)('open → save → reopen: %s', (fixture) => {
  it('round-trips the package model and media bytes', async () => {
    const original = await openDocument(await readFixtureBlob(fixture));
    const saved = await saveDocumentToBlob(original);
    const reopened = await openDocument(saved);

    expect(reopened.package).toEqual(original.package);

    // every media file survives byte-identically under its logical name
    for (const collection of ['Images', 'Audio', 'Video', 'Html'] as const) {
      expect(listFiles(reopened, collection)).toEqual(listFiles(original, collection));

      for (const name of listFiles(original, collection)) {
        const before = await getFile(original, collection, name);
        const after = await getFile(reopened, collection, name);
        expect(after?.size).toBe(before?.size);
        expect(Buffer.from(await after!.arrayBuffer())).toEqual(
          Buffer.from(await before!.arrayBuffer()),
        );
      }
    }

    // save computes hashes for every media file (SaveCore → EnsureFileHashes)
    const mediaCount = (['Images', 'Audio', 'Video', 'Html'] as const).reduce(
      (n, c) => n + listFiles(original, c).length,
      0,
    );
    expect(reopened.fileHashes.size).toBe(mediaCount);

    await closeDocument(original);
    await closeDocument(reopened);
  });

  it('is idempotent from the first save on', async () => {
    const first = await openDocument(await readFixtureBlob(fixture));
    const savedOnce = await saveDocumentToBlob(first);

    const second = await openDocument(savedOnce);
    const savedTwice = await saveDocumentToBlob(second);
    const third = await openDocument(savedTwice);

    expect(third.package).toEqual(second.package);
    expect(third.fileHashes).toEqual(second.fileHashes);

    await closeDocument(first);
    await closeDocument(second);
    await closeDocument(third);
  });
});

describe('container fidelity on save', () => {
  it('preserves unknown entries and the quality marker', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    expect(doc.package.hasQualityControl).toBe(true);

    const reopened = await openDocument(await saveDocumentToBlob(doc));
    expect(reopened.package.hasQualityControl).toBe(true);
    expect(reopened.container?.hasEntry('quality.marker')).toBe(true);

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('keeps [Content_Types].xml but drops merged Texts/ entries', async () => {
    const doc = await openDocument(await readFixtureBlob('test.siq'));
    const reopened = await openDocument(await saveDocumentToBlob(doc));

    expect(reopened.container?.hasEntry('[Content_Types].xml')).toBe(true);
    expect(reopened.container?.hasEntry('Texts/authors.xml')).toBe(false);
    expect(reopened.container?.hasEntry('Texts/sources.xml')).toBe(false);

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('drops the quality marker when the flag is cleared', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    doc.package.hasQualityControl = false;

    const reopened = await openDocument(await saveDocumentToBlob(doc));
    expect(reopened.container?.hasEntry('quality.marker')).toBe(false);
    expect(reopened.package.hasQualityControl).toBe(false);

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('keeps media entries stored and escaped under their original names', async () => {
    const doc = await openDocument(await readFixtureBlob('test.siq'));
    const reopened = await openDocument(await saveDocumentToBlob(doc));

    const escaped =
      'Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg';
    expect(reopened.container?.hasEntry(escaped)).toBe(true);

    await closeDocument(doc);
    await closeDocument(reopened);
  });
});

describe('media collection mutations', () => {
  it('add → hash invalidated and recomputed on save', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    const data = new TextEncoder().encode('new image bytes');

    addFile(doc, 'Images', 'новая картинка.png', data);
    expect(listFiles(doc, 'Images')).toContain('новая картинка.png');
    expect(await (await getFile(doc, 'Images', 'новая картинка.png'))?.text()).toBe(
      'new image bytes',
    );

    const reopened = await openDocument(await saveDocumentToBlob(doc));
    expect(listFiles(reopened, 'Images')).toContain('новая картинка.png');
    expect(
      reopened.container?.hasEntry(
        'Images/%D0%BD%D0%BE%D0%B2%D0%B0%D1%8F%20%D0%BA%D0%B0%D1%80%D1%82%D0%B8%D0%BD%D0%BA%D0%B0.png',
      ),
    ).toBe(true);
    expect(reopened.fileHashes.get('Images/новая картинка.png')).toBe(await sha256HexUpper(data));

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('remove → entry and hash gone after save', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    await ensureFileHashes(doc);
    expect(doc.fileHashes.has('Images/answer.png')).toBe(true);

    removeFile(doc, 'Images', 'answer.png');
    expect(listFiles(doc, 'Images')).not.toContain('answer.png');
    expect(doc.fileHashes.has('Images/answer.png')).toBe(false);

    const reopened = await openDocument(await saveDocumentToBlob(doc));
    expect(reopened.container?.hasEntry('Images/answer.png')).toBe(false);
    expect(reopened.fileHashes.has('Images/answer.png')).toBe(false);

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('rename → data copied, hash moved without recomputation', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    await ensureFileHashes(doc);
    const hash = doc.fileHashes.get('Images/answer.png');
    const originalBytes = await (await getFile(doc, 'Images', 'answer.png'))!.arrayBuffer();

    renameFile(doc, 'Images', 'answer.png', 'renamed answer.png');
    expect(doc.fileHashes.get('Images/renamed answer.png')).toBe(hash);
    expect(doc.fileHashes.has('Images/answer.png')).toBe(false);

    const reopened = await openDocument(await saveDocumentToBlob(doc));
    expect(listFiles(reopened, 'Images')).toContain('renamed answer.png');
    expect(listFiles(reopened, 'Images')).not.toContain('answer.png');

    const renamedBytes = await (await getFile(
      reopened,
      'Images',
      'renamed answer.png',
    ))!.arrayBuffer();
    expect(Buffer.from(renamedBytes)).toEqual(Buffer.from(originalBytes));
    expect(reopened.fileHashes.get('Images/renamed answer.png')).toBe(hash);

    await closeDocument(doc);
    await closeDocument(reopened);
  });

  it('rename of a missing file throws', () => {
    const doc = createDocument('p', 'a');
    expect(() => {
      renameFile(doc, 'Images', 'nope.png', 'x.png');
    }).toThrow(/does not exist/);
  });
});
