/**
 * New-package dialog: Classic (a filled rounds × themes × questions grid plus a
 * final) or Empty, with name/author/language. Creates the model and loads it as
 * a from-scratch (dirty, no source) document.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { currentLanguage } from '../i18n/index.js';
import { newClassicDocument, newEmptyDocument } from '../siq/document.js';
import { useEditor } from '../state/store.js';
import { NumberField, SelectField, TextField } from './fields.js';

type Template = 'classic' | 'empty';

export function NewPackageDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const loadDocument = useEditor((s) => s.loadDocument);

  const [template, setTemplate] = useState<Template>('classic');
  const [name, setName] = useState(t('newPkg.defaultName'));
  const [author, setAuthor] = useState('');
  const [rounds, setRounds] = useState(3);
  const [themes, setThemes] = useState(6);
  const [questions, setQuestions] = useState(5);
  const [basePrice, setBasePrice] = useState(100);

  const create = async (): Promise<void> => {
    const language = currentLanguage() === 'ru' ? 'ru-RU' : 'en-US';
    const labels = {
      roundName: (n: number) => t('newPkg.roundName', { number: n }),
      finalRoundName: t('newPkg.finalRoundName'),
      themeName: (n: number) => t('newPkg.themeName', { number: n }),
    };
    const doc =
      template === 'classic'
        ? newClassicDocument({
            name,
            author,
            language,
            rounds,
            themes,
            questions,
            basePrice,
            labels,
          })
        : newEmptyDocument(name, author, language);
    await loadDocument(doc, '', { sourceBlob: null, handle: null, dirty: true });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <h2 className="mb-4">{t('newPkg.heading')}</h2>

        <SelectField
          label={t('newPkg.template')}
          value={template}
          options={[
            { value: 'classic', label: t('newPkg.templateClassic') },
            { value: 'empty', label: t('newPkg.templateEmpty') },
          ]}
          onChange={(value) => {
            setTemplate(value as Template);
          }}
        />
        <TextField label={t('newPkg.name')} value={name} onCommit={setName} />
        <TextField label={t('newPkg.author')} value={author} onCommit={setAuthor} />

        {template === 'classic' && (
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label={t('newPkg.rounds')}
              value={rounds}
              min={1}
              max={20}
              onCommit={setRounds}
            />
            <NumberField
              label={t('newPkg.themes')}
              value={themes}
              min={1}
              max={50}
              onCommit={setThemes}
            />
            <NumberField
              label={t('newPkg.questions')}
              value={questions}
              min={1}
              max={20}
              onCommit={setQuestions}
            />
            <NumberField
              label={t('newPkg.basePrice')}
              value={basePrice}
              min={0}
              step={50}
              onCommit={setBasePrice}
            />
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="ghost-button" onClick={onClose}>
            {t('newPkg.cancel')}
          </button>
          <button type="button" className="primary-button" onClick={() => void create()}>
            {t('newPkg.create')}
          </button>
        </div>
      </div>
    </div>
  );
}
