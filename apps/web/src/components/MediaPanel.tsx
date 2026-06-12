/**
 * Media manager: the four collections (Images/Audio/Video/Html) with per-file
 * size, reference count, rename and remove. Adds go through the store overlay
 * (stored uncompressed by core on save).
 */
import {
  listFiles,
  mediaFileSize,
  MEDIA_COLLECTIONS,
  type MediaCollection,
} from '@siquesterplus/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditor } from '../state/store.js';
import { formatBytes } from '../util/format.js';
import { countMediaUsage } from '../util/usage.js';
import { ImageEditorDialog } from './media/ImageEditorDialog.js';
import { OptimizeDialog } from './media/OptimizeDialog.js';
import { TrimDialog } from './media/TrimDialog.js';

/** Which media dialog is open. */
type MediaDialog =
  | { kind: 'image'; name: string }
  | { kind: 'trim'; collection: 'Audio' | 'Video'; name: string }
  | { kind: 'optimize' }
  | null;

export function MediaPanel() {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const [dialog, setDialog] = useState<MediaDialog>(null);
  if (doc === null) return null;

  const usage = countMediaUsage(doc.package);

  return (
    <div className="editor">
      <div className="mb-2 flex items-center justify-between">
        <h2>{t('media.heading')}</h2>
        <button
          type="button"
          className="ghost-button"
          onClick={() => {
            setDialog({ kind: 'optimize' });
          }}
        >
          {t('media.optimizeAction')}
        </button>
      </div>
      {MEDIA_COLLECTIONS.map((collection) => (
        <CollectionSection
          key={collection}
          collection={collection}
          usage={usage}
          onEdit={(name) => {
            if (collection === 'Images') {
              setDialog({ kind: 'image', name });
            } else if (collection === 'Audio' || collection === 'Video') {
              setDialog({ kind: 'trim', collection, name });
            }
          }}
        />
      ))}
      {dialog?.kind === 'image' && (
        <ImageEditorDialog
          key={dialog.name}
          name={dialog.name}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'trim' && (
        <TrimDialog
          key={`${dialog.collection}/${dialog.name}`}
          collection={dialog.collection}
          name={dialog.name}
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'optimize' && (
        <OptimizeDialog
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

function CollectionSection({
  collection,
  usage,
  onEdit,
}: {
  collection: MediaCollection;
  usage: Map<string, number>;
  onEdit: (name: string) => void;
}) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const addMediaFile = useEditor((s) => s.addMediaFile);
  const removeMediaFile = useEditor((s) => s.removeMediaFile);
  const renameMediaFile = useEditor((s) => s.renameMediaFile);
  const inputRef = useRef<HTMLInputElement>(null);
  if (doc === null) return null;

  const files = listFiles(doc, collection);

  return (
    <section className="editor-section">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          {t(`media.collections.${collection}`)}{' '}
          <span className="text-slate-400">({files.length})</span>
        </h3>
        <button type="button" className="ghost-button" onClick={() => inputRef.current?.click()}>
          {t('media.addFiles')}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            for (const file of e.target.files ?? []) {
              addMediaFile(collection, file.name, file);
            }
            e.target.value = '';
          }}
        />
      </div>

      {files.length === 0 ? (
        <p className="muted">{t('media.empty')}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-400 uppercase">
              <th className="pb-1 font-medium">{t('media.name')}</th>
              <th className="pb-1 font-medium">{t('media.size')}</th>
              <th className="pb-1 font-medium">{t('media.usage')}</th>
              <th className="pb-1" />
            </tr>
          </thead>
          <tbody>
            {files.map((name) => {
              const size = mediaFileSize(doc, collection, name);
              const refs = usage.get(`${collection}/${name}`) ?? 0;
              return (
                <tr key={name} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="max-w-0 truncate py-1 pr-2" title={name}>
                    {name}
                  </td>
                  <td className="py-1 pr-2 text-slate-500">
                    {size === undefined ? '—' : formatBytes(size, t)}
                  </td>
                  <td className="py-1 pr-2">
                    {refs === 0 ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        {t('media.unused')}
                      </span>
                    ) : (
                      <span className="text-slate-500">{t('media.usedBy', { count: refs })}</span>
                    )}
                  </td>
                  <td className="py-1 text-right whitespace-nowrap">
                    {collection !== 'Html' && (
                      <button
                        type="button"
                        className="icon-button"
                        title={collection === 'Images' ? t('media.edit') : t('media.trim')}
                        onClick={() => {
                          onEdit(name);
                        }}
                      >
                        ✂
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      title={t('media.rename')}
                      onClick={() => {
                        const next = prompt(t('media.renamePrompt'), name);
                        if (next !== null && next !== '' && next !== name) {
                          renameMediaFile(collection, name, next);
                        }
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="icon-button danger"
                      title={t('media.remove')}
                      onClick={() => {
                        if (confirm(t('media.confirmRemove', { name }))) {
                          removeMediaFile(collection, name);
                        }
                      }}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
