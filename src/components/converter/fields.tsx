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

  const current = draft.trim() !== '' && Number.isFinite(Number(draft)) ? Number(draft) : value;

  const nudge = (direction: 1 | -1) => {
    const next = Math.min(
      max ?? Number.POSITIVE_INFINITY,
      Math.max(min, current + direction * step),
    );
    setDraft(String(next));
    onChange(next);
  };

  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {suffix ? <span className="field__suffix"> ({suffix})</span> : null}
      </label>
      <div className="number-control">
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
        <div className="number-control__buttons">
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            disabled={current <= min}
            onClick={() => nudge(-1)}
          >
            −
          </button>
          <button
            type="button"
            aria-label={`Increase ${label}`}
            disabled={max !== undefined && current >= max}
            onClick={() => nudge(1)}
          >
            +
          </button>
        </div>
      </div>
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
  const hintId = `${id}-hint`;

  return (
    <div className="toggle">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-describedby={hint ? hintId : undefined}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
