import { createDocument } from '@siquesterplus/core';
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
