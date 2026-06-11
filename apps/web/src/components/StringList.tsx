/**
 * Editable list of strings (authors, sources, right/wrong answers, …). Each row
 * commits on blur; add/remove commit immediately. The whole new array is handed
 * back so the caller controls how it lands in the model.
 */
import { useEffect, useState } from 'react';

interface StringListProps {
  label: string;
  values: readonly string[];
  onChange: (values: string[]) => void;
  addLabel: string;
  placeholder?: string;
  removeLabel: string;
}

export function StringList({
  label,
  values,
  onChange,
  addLabel,
  placeholder,
  removeLabel,
}: StringListProps) {
  return (
    <div className="string-list">
      <span className="field-label">{label}</span>
      {values.map((value, index) => (
        <StringRow
          key={index}
          value={value}
          placeholder={placeholder}
          removeLabel={removeLabel}
          onCommit={(next) => {
            const copy = [...values];
            copy[index] = next;
            onChange(copy);
          }}
          onRemove={() => {
            onChange(values.filter((_, i) => i !== index));
          }}
        />
      ))}
      <button
        type="button"
        className="ghost-button add-row"
        onClick={() => {
          onChange([...values, '']);
        }}
      >
        + {addLabel}
      </button>
    </div>
  );
}

interface StringRowProps {
  value: string;
  placeholder?: string | undefined;
  removeLabel: string;
  onCommit: (value: string) => void;
  onRemove: () => void;
}

function StringRow({ value, placeholder, removeLabel, onCommit, onRemove }: StringRowProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="string-row">
      <input
        type="text"
        value={draft}
        placeholder={placeholder}
        spellCheck
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={() => {
          if (draft !== value) onCommit(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <button type="button" className="icon-button" title={removeLabel} onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}
