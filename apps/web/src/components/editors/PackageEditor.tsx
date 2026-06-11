/** Package metadata editor (siq-format.md §3.1) + the package-level info block. */
import { listFiles, type SiqPackage } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { editPackageMeta } from '../../state/edit.js';
import { useEditor } from '../../state/store.js';
import { CheckboxField, NumberField, SelectField, Section, TextField } from '../fields.js';
import { InfoEditor } from '../InfoEditor.js';

const LANGUAGE_OPTIONS = ['', 'ru-RU', 'en-US'];

export function PackageEditor({ pkg }: { pkg: SiqPackage }) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const images = doc === null ? [] : listFiles(doc, 'Images');

  const logoName = pkg.logo.startsWith('@') ? pkg.logo.slice(1) : pkg.logo;
  const languageOptions = LANGUAGE_OPTIONS.includes(pkg.language)
    ? LANGUAGE_OPTIONS
    : [...LANGUAGE_OPTIONS, pkg.language];

  return (
    <div className="editor">
      <h2>{t('pkg.heading')}</h2>

      <Section title={t('pkg.heading')}>
        <TextField
          label={t('pkg.name')}
          value={pkg.name}
          onCommit={(name) => {
            editPackageMeta((draft) => {
              draft.name = name;
            });
          }}
        />
        <div className="field-row">
          <TextField
            label={t('pkg.id')}
            value={pkg.id}
            onCommit={(id) => {
              editPackageMeta((draft) => {
                draft.id = id;
              });
            }}
          />
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              editPackageMeta((draft) => {
                draft.id = crypto.randomUUID();
              });
            }}
          >
            {t('pkg.generateId')}
          </button>
        </div>
        <div className="field-row">
          <TextField
            label={t('pkg.restriction')}
            value={pkg.restriction}
            hint={t('pkg.restrictionHint')}
            onCommit={(restriction) => {
              editPackageMeta((draft) => {
                draft.restriction = restriction;
              });
            }}
          />
          <TextField
            label={t('pkg.date')}
            value={pkg.date}
            onCommit={(date) => {
              editPackageMeta((draft) => {
                draft.date = date;
              });
            }}
          />
        </div>
        <div className="field-row">
          <TextField
            label={t('pkg.publisher')}
            value={pkg.publisher}
            onCommit={(publisher) => {
              editPackageMeta((draft) => {
                draft.publisher = publisher;
              });
            }}
          />
          <TextField
            label={t('pkg.contactUri')}
            value={pkg.contactUri}
            onCommit={(contactUri) => {
              editPackageMeta((draft) => {
                draft.contactUri = contactUri;
              });
            }}
          />
        </div>
        <div className="field-row">
          <NumberField
            label={t('pkg.difficulty')}
            value={pkg.difficulty}
            min={0}
            max={10}
            onCommit={(difficulty) => {
              editPackageMeta((draft) => {
                draft.difficulty = difficulty;
              });
            }}
          />
          <SelectField
            label={t('pkg.language')}
            value={pkg.language}
            options={languageOptions.map((code) => ({
              value: code,
              label: code === '' ? t('pkg.logoNone') : code,
            }))}
            onChange={(language) => {
              editPackageMeta((draft) => {
                draft.language = language;
              });
            }}
          />
        </div>
        <SelectField
          label={t('pkg.logo')}
          value={logoName}
          options={[
            { value: '', label: t('pkg.logoNone') },
            ...images.map((name) => ({ value: name, label: name })),
          ]}
          onChange={(name) => {
            editPackageMeta((draft) => {
              draft.logo = name === '' ? '' : `@${name}`;
            });
          }}
        />
        <TextField
          label={t('pkg.tags')}
          value={pkg.tags.join(', ')}
          hint={t('pkg.tagsHint')}
          onCommit={(value) => {
            const tags = value
              .split(',')
              .map((tag) => tag.trim())
              .filter((tag) => tag !== '');
            editPackageMeta((draft) => {
              draft.tags = tags;
            });
          }}
        />
        <CheckboxField
          label={`${t('pkg.qualityControl')} — ${t('pkg.qualityControlHint')}`}
          checked={pkg.hasQualityControl}
          onChange={(checked) => {
            editPackageMeta((draft) => {
              draft.hasQualityControl = checked;
            });
          }}
        />
      </Section>

      <Section title={t('info.authors')}>
        <InfoEditor
          info={pkg.info}
          patch={(recipe) => {
            editPackageMeta((draft) => {
              recipe(draft.info);
            });
          }}
        />
      </Section>
    </div>
  );
}
