import { useEffect, useId, useState } from 'react';

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  hint?: string;
}

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  suffix,
  hint,
}: NumberFieldProps) {
  const id = useId();
  // Keep a text draft so the field can be empty or half-typed while editing.
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(parsed)) return;
    onChange(parsed);
  };

  const settle = () => {
    const parsed = Number(draft);
    const next =
      draft.trim() !== '' && Number.isFinite(parsed)
        ? Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min, parsed))
        : value;

    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {suffix ? <span className="field__suffix"> ({suffix})</span> : null}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const raw = event.currentTarget.value;
          setDraft(raw);
          commit(raw);
        }}
        onBlur={settle}
      />
      {hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}

export function Toggle({ label, checked, onChange, hint }: ToggleProps) {
  const id = useId();

  return (
    <div className="toggle">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <label htmlFor={id}>{label}</label>
      {hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  );
}
