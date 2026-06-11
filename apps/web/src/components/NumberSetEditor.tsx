/** Editor for a `numberSet` param (stake/secret price range), siq-format.md §3.4. */
import type { NumberSet } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { NumberField } from './fields.js';

interface NumberSetEditorProps {
  label: string;
  value: NumberSet | undefined;
  onChange: (value: NumberSet) => void;
}

const DEFAULT: NumberSet = { minimum: 0, maximum: 0, step: 0 };

export function NumberSetEditor({ label, value, onChange }: NumberSetEditorProps) {
  const { t } = useTranslation();
  const current = value ?? DEFAULT;

  return (
    <div className="numberset-editor">
      <span className="field-label">{label}</span>
      <div className="numberset-row">
        <NumberField
          label={t('numberSet.minimum')}
          value={current.minimum}
          onCommit={(minimum) => {
            onChange({ ...current, minimum });
          }}
        />
        <NumberField
          label={t('numberSet.maximum')}
          value={current.maximum}
          onCommit={(maximum) => {
            onChange({ ...current, maximum });
          }}
        />
        <NumberField
          label={t('numberSet.step')}
          value={current.step}
          min={0}
          onCommit={(step) => {
            onChange({ ...current, step });
          }}
        />
      </div>
    </div>
  );
}
