/**
 * Top toolbar: file actions (new/open/save), undo/redo, the save state, and the
 * language + theme switches. Open uses the File System Access picker when
 * available (keeping a handle for in-place save), else a plain file input.
 */
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { currentLanguage, setLanguage, SUPPORTED_LANGUAGES } from '../i18n/index.js';
import { openSiqBlob } from '../siq/document.js';
import { openWithPicker, supportsOpenPicker } from '../siq/openFile.js';
import { useEditor } from '../state/store.js';
import type { Theme } from '../util/theme.js';

interface ToolbarProps {
  onNew: () => void;
  theme: Theme;
  onToggleTheme: () => void;
}

export function Toolbar({ onNew, theme, onToggleTheme }: ToolbarProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  const doc = useEditor((s) => s.doc);
  const dirty = useEditor((s) => s.dirty);
  const saving = useEditor((s) => s.saving);
  const loadDocument = useEditor((s) => s.loadDocument);
  const save = useEditor((s) => s.save);
  const saveAs = useEditor((s) => s.saveAs);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);

  const loadBlob = async (
    blob: Blob,
    name: string,
    handle: FileSystemFileHandle | null,
  ): Promise<void> => {
    const opened = await openSiqBlob(blob);
    await loadDocument(opened, name, { sourceBlob: blob, handle, dirty: false });
  };

  const onOpen = async (): Promise<void> => {
    if (supportsOpenPicker()) {
      const file = await openWithPicker();
      if (file !== null) {
        await loadBlob(file.blob, file.name, file.handle);
      }
    } else {
      inputRef.current?.click();
    }
  };

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
      <span className="mr-2 font-semibold text-sky-600 dark:text-sky-400">{t('app.title')}</span>

      <button type="button" className="ghost-button" onClick={onNew}>
        {t('toolbar.new')}
      </button>
      <button type="button" className="ghost-button" onClick={() => void onOpen()}>
        {t('toolbar.open')}
      </button>
      <button
        type="button"
        className="primary-button"
        disabled={doc === null || saving}
        onClick={() => void save()}
      >
        {saving ? t('status.saving') : t('toolbar.save')}
      </button>
      <button
        type="button"
        className="ghost-button"
        disabled={doc === null || saving}
        onClick={() => void saveAs()}
      >
        {t('toolbar.saveAs')}
      </button>

      <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />

      <button
        type="button"
        className="icon-button"
        title={t('toolbar.undo')}
        disabled={!canUndo}
        onClick={undo}
      >
        ↶
      </button>
      <button
        type="button"
        className="icon-button"
        title={t('toolbar.redo')}
        disabled={!canRedo}
        onClick={redo}
      >
        ↷
      </button>

      <div className="ml-auto flex items-center gap-3">
        {doc !== null && (
          <span className="text-xs text-slate-400">
            {dirty ? `● ${t('status.dirty')}` : t('status.saved')}
          </span>
        )}
        <select
          className="w-auto!"
          value={currentLanguage()}
          aria-label={t('toolbar.language')}
          onChange={(e) => {
            void setLanguage(e.target.value as (typeof SUPPORTED_LANGUAGES)[number]);
          }}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {lang.toUpperCase()}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-button"
          title={t('toolbar.theme')}
          onClick={onToggleTheme}
        >
          {theme === 'dark' ? '☀' : '☾'}
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".siq"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file !== undefined) {
            void loadBlob(file, file.name, null);
          }
          e.target.value = '';
        }}
      />
    </header>
  );
}
