/** Theme editor: name and the theme-level info block. */
import type { Theme } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { editTheme } from '../../state/edit.js';
import { Section, TextField } from '../fields.js';
import { InfoEditor } from '../InfoEditor.js';

export function ThemeEditor({
  theme,
  round,
  index,
}: {
  theme: Theme;
  round: number;
  index: number;
}) {
  const { t } = useTranslation();

  return (
    <div className="editor">
      <h2>{t('theme.heading')}</h2>
      <Section title={t('theme.heading')}>
        <TextField
          label={t('theme.name')}
          value={theme.name}
          onCommit={(name) => {
            editTheme(round, index, (draft) => {
              draft.name = name;
            });
          }}
        />
      </Section>
      <Section title={t('info.authors')}>
        <InfoEditor
          info={theme.info}
          patch={(recipe) => {
            editTheme(round, index, (draft) => {
              recipe(draft.info);
            });
          }}
        />
      </Section>
    </div>
  );
}
