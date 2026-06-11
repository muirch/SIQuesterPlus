/** Round editor: name, type (standard/final), and the round-level info block. */
import { RoundTypes, type Round } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { editRound } from '../../state/edit.js';
import { SelectField, Section, TextField } from '../fields.js';
import { InfoEditor } from '../InfoEditor.js';

export function RoundEditor({ round, index }: { round: Round; index: number }) {
  const { t } = useTranslation();

  return (
    <div className="editor">
      <h2>{t('round.heading')}</h2>
      <Section title={t('round.heading')}>
        <TextField
          label={t('round.name')}
          value={round.name}
          onCommit={(name) => {
            editRound(index, (draft) => {
              draft.name = name;
            });
          }}
        />
        <SelectField
          label={t('round.type')}
          value={round.type === RoundTypes.Final ? RoundTypes.Final : RoundTypes.Standart}
          options={[
            { value: RoundTypes.Standart, label: t('round.typeStandart') },
            { value: RoundTypes.Final, label: t('round.typeFinal') },
          ]}
          onChange={(type) => {
            editRound(index, (draft) => {
              draft.type = type;
            });
          }}
        />
      </Section>
      <Section title={t('info.authors')}>
        <InfoEditor
          info={round.info}
          patch={(recipe) => {
            editRound(index, (draft) => {
              recipe(draft.info);
            });
          }}
        />
      </Section>
    </div>
  );
}
