/**
 * Picks a media file from a collection for a content item, or uploads a new one
 * (added to the overlay via the store, stored uncompressed by core on save).
 */
import { listFiles, type MediaCollection } from '@siquesterplus/core';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditor } from '../state/store.js';

interface MediaPickerProps {
  collection: MediaCollection;
  value: string;
  onChange: (name: string) => void;
}

export function MediaPicker({ collection, value, onChange }: MediaPickerProps) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const addMediaFile = useEditor((s) => s.addMediaFile);
  const inputRef = useRef<HTMLInputElement>(null);

  const files = doc === null ? [] : listFiles(doc, collection);
  const missing = value !== '' && !files.includes(value);

  return (
    <div className="media-picker">
      <select
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">{t('content.noFile')}</option>
        {missing && (
          <option value={value}>
            {value} ({t('content.missingFile')})
          </option>
        )}
        {files.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <button type="button" className="ghost-button" onClick={() => inputRef.current?.click()}>
        {t('content.selectFile')}
      </button>
      <input
        ref={inputRef}
        type="file"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file !== undefined) {
            addMediaFile(collection, file.name, file);
            onChange(file.name);
          }
          e.target.value = '';
        }}
      />
    </div>
  );
}
