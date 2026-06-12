/**
 * The editor store (Zustand). Holds the open document, the selection, and an
 * undo/redo history of immutable edit-states. Every mutation clones only the
 * part it changes (the package model, or the media overlay) and replaces the
 * reference, so history snapshots are cheap and React re-renders correctly.
 *
 * Autosave (IndexedDB) is debounced here: the logical model is persisted on
 * every edit, media blobs only when the overlay changes — never a full re-zip.
 */
import {
  addFile,
  removeFile,
  renameFile,
  updateMediaReferences,
  type MediaCollection,
  type SiqDocument,
  type SiqPackage,
} from '@siquesterplus/core';
import { create } from 'zustand';

import {
  clearAutosave,
  loadAutosave,
  saveMedia,
  saveSession,
  saveSource,
  type AutosaveMeta,
  type RestoredAutosave,
} from '../siq/autosave.js';
import { documentToBlob, suggestedFileName } from '../siq/document.js';
import { saveBlob, writeToHandle } from '../siq/saveBlob.js';
import { clampSelection, PACKAGE_SELECTION, type Selection } from './selection.js';

/** The mutable, undoable part of a document (everything but the zip container). */
interface EditState {
  package: SiqPackage;
  fileHashes: SiqDocument['fileHashes'];
  overlay: SiqDocument['overlay'];
  consumedEntries: SiqDocument['consumedEntries'];
}

const HISTORY_LIMIT = 100;
const AUTOSAVE_DELAY_MS = 600;

/** Replaces `oldName`'s bytes with `data` (under `newName` when transcoding changed the extension). */
export interface MediaReplacement {
  collection: MediaCollection;
  oldName: string;
  newName: string;
  /** Must be a Blob: the autosave layer persists overlay files as blobs. */
  data: Blob;
}

export interface EditorState {
  doc: SiqDocument | null;
  selection: Selection;
  fileName: string;
  fileHandle: FileSystemFileHandle | null;
  hasSource: boolean;
  dirty: boolean;
  saving: boolean;
  autosavedAt: number | null;
  restored: RestoredAutosave | null;
  past: EditState[];
  future: EditState[];

  // lifecycle
  loadDocument: (doc: SiqDocument, fileName: string, opts: LoadOptions) => Promise<void>;
  checkAutosave: () => Promise<void>;
  acceptRestore: () => void;
  discardRestore: () => Promise<void>;

  // editing
  editPackage: (recipe: (pkg: SiqPackage) => void, selection?: Selection) => void;
  editMedia: (op: (doc: SiqDocument) => void) => void;
  addMediaFile: (collection: MediaCollection, name: string, data: Blob) => void;
  removeMediaFile: (collection: MediaCollection, name: string) => void;
  renameMediaFile: (collection: MediaCollection, oldName: string, newName: string) => void;
  replaceMediaFiles: (replacements: readonly MediaReplacement[]) => void;

  // history
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // navigation
  select: (selection: Selection) => void;

  // persistence
  save: () => Promise<void>;
  saveAs: () => Promise<void>;
}

interface LoadOptions {
  sourceBlob: Blob | null;
  handle: FileSystemFileHandle | null;
  dirty: boolean;
}

function snapshot(doc: SiqDocument): EditState {
  return {
    package: doc.package,
    fileHashes: doc.fileHashes,
    overlay: doc.overlay,
    consumedEntries: doc.consumedEntries,
  };
}

function withEdit(doc: SiqDocument, edit: EditState): SiqDocument {
  return {
    package: edit.package,
    fileHashes: edit.fileHashes,
    container: doc.container,
    overlay: edit.overlay,
    consumedEntries: edit.consumedEntries,
  };
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;

function cancelScheduledSave(): void {
  if (autosaveTimer !== null) {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
  }
}

function scheduleSessionSave(doc: SiqDocument, meta: AutosaveMeta): void {
  cancelScheduledSave();
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    void saveSession(doc, meta);
  }, AUTOSAVE_DELAY_MS);
}

export const useEditor = create<EditorState>((set, get) => {
  function metaOf(
    state: Pick<EditorState, 'doc' | 'fileName' | 'hasSource'>,
    dirty: boolean,
  ): AutosaveMeta {
    return {
      name: state.doc?.package.name ?? '',
      fileName: state.fileName,
      hasSource: state.hasSource,
      dirty,
    };
  }

  function commit(next: EditState, selection?: Selection): void {
    const state = get();
    const doc = state.doc;
    if (doc === null) return;

    const past = [...state.past, snapshot(doc)];
    if (past.length > HISTORY_LIMIT) past.shift();

    const newDoc = withEdit(doc, next);
    set({
      doc: newDoc,
      past,
      future: [],
      dirty: true,
      ...(selection !== undefined ? { selection } : {}),
    });
    scheduleSessionSave(
      newDoc,
      metaOf({ doc: newDoc, fileName: state.fileName, hasSource: state.hasSource }, true),
    );
  }

  // After an explicit save the recovery data stays (source + media + model) but
  // is flagged clean, so a later tab close won't offer a stale recovery.
  async function markAutosaveClean(): Promise<void> {
    cancelScheduledSave();
    const state = get();
    if (state.doc !== null) {
      await saveSession(
        state.doc,
        metaOf({ doc: state.doc, fileName: state.fileName, hasSource: state.hasSource }, false),
      );
    }
  }

  return {
    doc: null,
    selection: PACKAGE_SELECTION,
    fileName: '',
    fileHandle: null,
    hasSource: false,
    dirty: false,
    saving: false,
    autosavedAt: null,
    restored: null,
    past: [],
    future: [],

    async loadDocument(doc, fileName, opts) {
      set({
        doc,
        fileName,
        fileHandle: opts.handle,
        hasSource: opts.sourceBlob !== null,
        dirty: opts.dirty,
        selection: PACKAGE_SELECTION,
        past: [],
        future: [],
        restored: null,
        autosavedAt: null,
      });
      const meta: AutosaveMeta = {
        name: doc.package.name,
        fileName,
        hasSource: opts.sourceBlob !== null,
        dirty: opts.dirty,
      };
      await saveSource(opts.sourceBlob);
      await saveMedia(doc);
      await saveSession(doc, meta);
    },

    async checkAutosave() {
      if (get().doc !== null) return;
      const restored = await loadAutosave();
      if (restored === null) return;
      // only an unsaved (dirty) autosave is worth offering to recover
      if (restored.meta.dirty) {
        set({ restored });
      } else {
        await clearAutosave();
      }
    },

    acceptRestore() {
      const restored = get().restored;
      if (restored === null) return;
      set({
        doc: restored.doc,
        fileName: restored.meta.fileName,
        fileHandle: null,
        hasSource: restored.meta.hasSource,
        dirty: true,
        selection: PACKAGE_SELECTION,
        past: [],
        future: [],
        restored: null,
        autosavedAt: restored.savedAt,
      });
    },

    async discardRestore() {
      set({ restored: null });
      await clearAutosave();
    },

    editPackage(recipe, selection) {
      const doc = get().doc;
      if (doc === null) return;
      const next = structuredClone(doc.package);
      recipe(next);
      commit({ ...snapshot(doc), package: next }, selection);
    },

    editMedia(op) {
      const doc = get().doc;
      if (doc === null) return;
      const overlay = structuredClone(doc.overlay);
      const fileHashes = structuredClone(doc.fileHashes);
      const temp: SiqDocument = {
        package: doc.package,
        fileHashes,
        container: doc.container,
        overlay,
        consumedEntries: doc.consumedEntries,
      };
      op(temp);
      commit({ package: doc.package, fileHashes, overlay, consumedEntries: doc.consumedEntries });
      const state = get();
      if (state.doc !== null) {
        void saveMedia(state.doc);
      }
    },

    addMediaFile(collection, name, data) {
      get().editMedia((doc) => {
        addFile(doc, collection, name, data);
      });
    },

    removeMediaFile(collection, name) {
      get().editMedia((doc) => {
        removeFile(doc, collection, name);
      });
    },

    renameMediaFile(collection, oldName, newName) {
      get().editMedia((doc) => {
        renameFile(doc, collection, oldName, newName);
      });
    },

    // One history entry for the whole batch: the model (rewritten references)
    // and the overlay (replaced bytes) must move together through undo/redo.
    replaceMediaFiles(replacements) {
      const doc = get().doc;
      if (doc === null || replacements.length === 0) return;
      const pkg = structuredClone(doc.package);
      const overlay = structuredClone(doc.overlay);
      const fileHashes = structuredClone(doc.fileHashes);
      const temp: SiqDocument = {
        package: pkg,
        fileHashes,
        container: doc.container,
        overlay,
        consumedEntries: doc.consumedEntries,
      };
      for (const { collection, oldName, newName, data } of replacements) {
        removeFile(temp, collection, oldName);
        addFile(temp, collection, newName, data);
        if (newName !== oldName) {
          updateMediaReferences(pkg, collection, oldName, newName);
        }
      }
      commit({ package: pkg, fileHashes, overlay, consumedEntries: doc.consumedEntries });
      const state = get();
      if (state.doc !== null) {
        void saveMedia(state.doc);
      }
    },

    undo() {
      const state = get();
      const doc = state.doc;
      if (doc === null || state.past.length === 0) return;
      const past = [...state.past];
      const previous = past.pop();
      if (previous === undefined) return;
      const future = [snapshot(doc), ...state.future];
      const newDoc = withEdit(doc, previous);
      set({
        doc: newDoc,
        past,
        future,
        dirty: true,
        selection: clampSelection(state.selection, newDoc.package.rounds),
      });
      scheduleSessionSave(
        newDoc,
        metaOf({ doc: newDoc, fileName: state.fileName, hasSource: state.hasSource }, true),
      );
      void saveMedia(newDoc);
    },

    redo() {
      const state = get();
      const doc = state.doc;
      if (doc === null || state.future.length === 0) return;
      const future = [...state.future];
      const nextEdit = future.shift();
      if (nextEdit === undefined) return;
      const past = [...state.past, snapshot(doc)];
      const newDoc = withEdit(doc, nextEdit);
      set({
        doc: newDoc,
        past,
        future,
        dirty: true,
        selection: clampSelection(state.selection, newDoc.package.rounds),
      });
      scheduleSessionSave(
        newDoc,
        metaOf({ doc: newDoc, fileName: state.fileName, hasSource: state.hasSource }, true),
      );
      void saveMedia(newDoc);
    },

    canUndo() {
      return get().past.length > 0;
    },

    canRedo() {
      return get().future.length > 0;
    },

    select(selection) {
      set({ selection });
    },

    async save() {
      const state = get();
      const doc = state.doc;
      if (doc === null) return;

      set({ saving: true });
      try {
        const blob = await documentToBlob(doc);
        if (state.fileHandle !== null) {
          await writeToHandle(state.fileHandle, blob);
          set({ dirty: false });
        } else {
          const result = await saveBlob(
            blob,
            state.fileName || suggestedFileName(doc.package.name),
          );
          if (result === null) return; // user cancelled
          set({ fileHandle: result.handle, fileName: result.name, dirty: false });
        }
        await markAutosaveClean();
      } finally {
        set({ saving: false });
      }
    },

    async saveAs() {
      const state = get();
      const doc = state.doc;
      if (doc === null) return;

      set({ saving: true });
      try {
        const blob = await documentToBlob(doc);
        const result = await saveBlob(blob, suggestedFileName(doc.package.name));
        if (result === null) return;
        set({ fileHandle: result.handle, fileName: result.name, dirty: false });
        await markAutosaveClean();
      } finally {
        set({ saving: false });
      }
    },
  };
});
