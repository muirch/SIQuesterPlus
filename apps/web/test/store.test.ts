import { createDocument, getFile, listFiles } from '@siquesterplus/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { editPackageMeta } from '../src/state/edit.js';
import { clearAutosave } from '../src/siq/autosave.js';
import { addQuestion, addRound, addTheme, deleteRound } from '../src/state/structure.js';
import { useEditor } from '../src/state/store.js';

beforeEach(async () => {
  await clearAutosave();
  const doc = createDocument('Test', 'A');
  await useEditor.getState().loadDocument(doc, '', { sourceBlob: null, handle: null, dirty: true });
});

describe('editor store', () => {
  it('undoes and redoes a metadata edit', () => {
    editPackageMeta((pkg) => {
      pkg.name = 'Renamed';
    });
    expect(useEditor.getState().doc?.package.name).toBe('Renamed');

    useEditor.getState().undo();
    expect(useEditor.getState().doc?.package.name).toBe('Test');
    expect(useEditor.getState().canUndo()).toBe(false);

    useEditor.getState().redo();
    expect(useEditor.getState().doc?.package.name).toBe('Renamed');
  });

  it('keeps each edit as a separate, independent history entry', () => {
    editPackageMeta((pkg) => {
      pkg.publisher = 'P1';
    });
    editPackageMeta((pkg) => {
      pkg.publisher = 'P2';
    });
    useEditor.getState().undo();
    expect(useEditor.getState().doc?.package.publisher).toBe('P1');
    useEditor.getState().undo();
    expect(useEditor.getState().doc?.package.publisher).toBe('');
  });

  it('adds a round and selects it', () => {
    addRound();
    const state = useEditor.getState();
    expect(state.doc?.package.rounds).toHaveLength(1);
    expect(state.selection).toEqual({ kind: 'round', round: 0 });
  });

  it('adds a question under a theme', () => {
    addRound();
    addTheme(0);
    addQuestion(0, 0);
    const round = useEditor.getState().doc?.package.rounds[0];
    expect(round?.themes[0]?.questions).toHaveLength(1);
  });

  it('clamps the selection after deleting the selected round', () => {
    addRound();
    addRound();
    useEditor.getState().select({ kind: 'round', round: 1 });
    deleteRound(1);
    expect(useEditor.getState().doc?.package.rounds).toHaveLength(1);
    expect(useEditor.getState().selection).toEqual({ kind: 'round', round: 0 });
  });

  it('does not mutate prior history snapshots (immutable edits)', () => {
    editPackageMeta((pkg) => {
      pkg.name = 'First';
    });
    const firstDoc = useEditor.getState().doc;
    editPackageMeta((pkg) => {
      pkg.name = 'Second';
    });
    // the earlier package object must be untouched by the later edit
    expect(firstDoc?.package.name).toBe('First');
  });
});

describe('replaceMediaFiles', () => {
  /** A doc with `Images/a.png`, a question referencing it, and it as the logo. */
  function seedImageWithRefs() {
    const s = useEditor.getState();
    s.addMediaFile('Images', 'a.png', new Blob(['original bytes']));
    addRound();
    addTheme(0);
    addQuestion(0, 0);
    s.editPackage((pkg) => {
      pkg.logo = '@a.png';
      pkg.rounds[0]!.themes[0]!.questions[0]!.parameters.set('question', {
        type: 'content',
        isRef: false,
        simpleValue: '',
        contentValue: [
          { type: 'image', value: 'a.png', isRef: true, durationSeconds: 0, waitForFinish: true },
        ],
      });
    });
  }

  function questionItemValue(): string | undefined {
    return useEditor
      .getState()
      .doc?.package.rounds[0]?.themes[0]?.questions[0]?.parameters.get('question')
      ?.contentValue?.[0]?.value;
  }

  it('replaces the file and rewrites references atomically', async () => {
    seedImageWithRefs();
    const doc = useEditor.getState().doc!;
    doc.fileHashes.set('Images/a.png', 'STALEHASH');

    useEditor
      .getState()
      .replaceMediaFiles([
        { collection: 'Images', oldName: 'a.png', newName: 'a.webp', data: new Blob(['smaller']) },
      ]);

    const state = useEditor.getState();
    expect(listFiles(state.doc!, 'Images')).toEqual(['a.webp']);
    expect(state.doc?.package.logo).toBe('@a.webp');
    expect(questionItemValue()).toBe('a.webp');
    // both the old and the new key are absent: the hash recomputes on save
    expect(state.doc?.fileHashes.has('Images/a.png')).toBe(false);
    expect(state.doc?.fileHashes.has('Images/a.webp')).toBe(false);
    expect(await (await getFile(state.doc!, 'Images', 'a.webp'))?.text()).toBe('smaller');
  });

  it('restores files, references and hashes with a single undo', () => {
    seedImageWithRefs();
    useEditor.getState().doc!.fileHashes.set('Images/a.png', 'STALEHASH');

    useEditor
      .getState()
      .replaceMediaFiles([
        { collection: 'Images', oldName: 'a.png', newName: 'a.webp', data: new Blob(['smaller']) },
      ]);
    useEditor.getState().undo();

    const state = useEditor.getState();
    expect(listFiles(state.doc!, 'Images')).toEqual(['a.png']);
    expect(state.doc?.package.logo).toBe('@a.png');
    expect(questionItemValue()).toBe('a.png');
    expect(state.doc?.fileHashes.get('Images/a.png')).toBe('STALEHASH');
  });

  it('keeps references untouched when the name does not change', async () => {
    seedImageWithRefs();

    useEditor
      .getState()
      .replaceMediaFiles([
        { collection: 'Images', oldName: 'a.png', newName: 'a.png', data: new Blob(['edited']) },
      ]);

    const state = useEditor.getState();
    expect(listFiles(state.doc!, 'Images')).toEqual(['a.png']);
    expect(state.doc?.package.logo).toBe('@a.png');
    expect(questionItemValue()).toBe('a.png');
    expect(await (await getFile(state.doc!, 'Images', 'a.png'))?.text()).toBe('edited');
  });

  it('is a no-op for an empty batch', () => {
    seedImageWithRefs();
    const before = useEditor.getState().past.length;

    useEditor.getState().replaceMediaFiles([]);

    expect(useEditor.getState().past.length).toBe(before);
  });
});
