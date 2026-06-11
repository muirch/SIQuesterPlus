import {
  addFile,
  createDocument,
  listFiles,
  openDocument,
  saveDocumentToBlob,
} from '@siquesterplus/core';
import { afterEach, describe, expect, it } from 'vitest';

import {
  clearAutosave,
  loadAutosave,
  saveMedia,
  saveSession,
  saveSource,
  type AutosaveMeta,
} from '../src/siq/autosave.js';

afterEach(async () => {
  await clearAutosave();
});

const meta = (over: Partial<AutosaveMeta>): AutosaveMeta => ({
  name: 'Quiz',
  fileName: '',
  hasSource: false,
  dirty: true,
  ...over,
});

describe('autosave round-trip', () => {
  it('restores an edited from-scratch package that still saves to a valid .siq', async () => {
    const doc = createDocument('My Quiz', 'Author');
    addFile(doc, 'Images', 'logo.png', new Uint8Array([1, 2, 3]));
    doc.package.logo = '@logo.png';

    await saveSource(null);
    await saveMedia(doc);
    await saveSession(doc, meta({ name: 'My Quiz' }));

    const restored = await loadAutosave();
    expect(restored).not.toBeNull();
    expect(restored?.meta.dirty).toBe(true);
    expect(restored?.doc.package.name).toBe('My Quiz');
    expect(restored?.doc.package.logo).toBe('@logo.png');
    expect(listFiles(restored!.doc, 'Images')).toContain('logo.png');

    // the recovered document must still serialize to a package SIGame can load
    const blob = await saveDocumentToBlob(restored!.doc);
    const reopened = await openDocument(blob);
    expect(reopened.package.name).toBe('My Quiz');
    expect(listFiles(reopened, 'Images')).toContain('logo.png');
  });

  it('restores a package opened from a file, keeping its source media', async () => {
    const original = createDocument('Original', 'A');
    addFile(original, 'Images', 'a.png', new Uint8Array([9, 9, 9]));
    original.package.logo = '@a.png';
    const sourceBlob = await saveDocumentToBlob(original);

    const opened = await openDocument(sourceBlob);
    opened.package.name = 'Edited';

    await saveSource(sourceBlob);
    await saveMedia(opened);
    await saveSession(opened, meta({ name: 'Edited', fileName: 'orig.siq', hasSource: true }));

    const restored = await loadAutosave();
    expect(restored?.doc.container).not.toBeNull();
    expect(restored?.doc.package.name).toBe('Edited');

    const blob = await saveDocumentToBlob(restored!.doc);
    const reopened = await openDocument(blob);
    // media that lived in the source archive (not the overlay) survived the trip
    expect(listFiles(reopened, 'Images')).toContain('a.png');
  });

  it('returns null when nothing was autosaved', async () => {
    expect(await loadAutosave()).toBeNull();
  });
});
