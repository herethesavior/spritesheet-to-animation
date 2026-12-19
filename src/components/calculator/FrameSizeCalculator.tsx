import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  calculateFrameSize,
  type FrameSizeInput,
  formatDimension,
  formatFrameSize,
} from '../../lib/spritesheet/frame-size';

const DEFAULTS: Record<keyof FrameSizeInput, string> = {
  sheetWidth: '512',
  sheetHeight: '256',
  columns: '8',
  rows: '4',
  marginLeft: '0',
  marginRight: '0',
  marginTop: '0',
  marginBottom: '0',
  spacingX: '0',
  spacingY: '0',
};

const FIELDS: {
  key: keyof FrameSizeInput;
  label: string;
  group: 'sheet' | 'grid' | 'margin' | 'spacing';
}[] = [
  { key: 'sheetWidth', label: 'Sheet width', group: 'sheet' },
  { key: 'sheetHeight', label: 'Sheet height', group: 'sheet' },
  { key: 'columns', label: 'Columns', group: 'grid' },
  { key: 'rows', label: 'Rows', group: 'grid' },
  { key: 'marginLeft', label: 'Left margin', group: 'margin' },
  { key: 'marginRight', label: 'Right margin', group: 'margin' },
  { key: 'marginTop', label: 'Top margin', group: 'margin' },
  { key: 'marginBottom', label: 'Bottom margin', group: 'margin' },
  { key: 'spacingX', label: 'Horizontal spacing', group: 'spacing' },
  { key: 'spacingY', label: 'Vertical spacing', group: 'spacing' },
];

function toInput(drafts: Record<keyof FrameSizeInput, string>): FrameSizeInput {
  const number = (raw: string) => (raw.trim() === '' ? Number.NaN : Number(raw));
  return {
    sheetWidth: number(drafts.sheetWidth),
    sheetHeight: number(drafts.sheetHeight),
    columns: number(drafts.columns),
    rows: number(drafts.rows),
    marginLeft: number(drafts.marginLeft),
    marginRight: number(drafts.marginRight),
    marginTop: number(drafts.marginTop),
    marginBottom: number(drafts.marginBottom),
    spacingX: number(drafts.spacingX),
    spacingY: number(drafts.spacingY),
  };
}

export default function FrameSizeCalculator() {
  const uid = useId();
  const [drafts, setDrafts] = useState(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const input = useMemo(() => toInput(drafts), [drafts]);
  const outcome = useMemo(() => calculateFrameSize(input), [input]);

  const issues = useMemo(() => {
    const map = new Map<keyof FrameSizeInput, string>();
    if (!outcome.ok) {
      for (const issue of outcome.issues) {
        if (!map.has(issue.field)) map.set(issue.field, issue.message);
      }
    }
    return map;
  }, [outcome]);

  const setField = (key: keyof FrameSizeInput, value: string) => {
    setDrafts((current) => ({ ...current, [key]: value }));
    setCopyStatus('');
  };

  const reset = () => {
    setDrafts(DEFAULTS);
    setCopyStatus('');
  };

  const copy = async () => {
    if (!outcome.ok) return;
    const text = formatFrameSize(input, outcome.value);
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus('Results copied to the clipboard.');
    } catch {
      setCopyStatus('Could not copy. Select the result text and copy it manually.');
    }
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyStatus(''), 2500);
  };

  const groups = [
    { id: 'sheet', legend: 'Sheet size (px)' },
    { id: 'grid', legend: 'Grid' },
    { id: 'margin', legend: 'Margins (px)' },
    { id: 'spacing', legend: 'Spacing between frames (px)' },
  ] as const;

  const remainderNote = outcome.ok
    ? [
        outcome.value.remainderX > 0 ? `${outcome.value.remainderX} px left over horizontally` : '',
        outcome.value.remainderY > 0 ? `${outcome.value.remainderY} px left over vertically` : '',
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <section
      className="calculator"
      aria-labelledby="frame-size-calculator"
      data-ready={ready ? 'true' : 'false'}
    >
      <div className="calculator__head">
        <h2 id="frame-size-calculator">Frame size calculator</h2>
        <p className="field__hint">
          Enter the full sheet size and the grid you count on it. Everything is calculated in this
          page - no file is uploaded.
        </p>
      </div>

      <form className="calculator__form" onSubmit={(event) => event.preventDefault()} noValidate>
        {groups.map((group) => (
          <fieldset className="calculator__group" key={group.id}>
            <legend>{group.legend}</legend>
            <div className="field-row">
              {FIELDS.filter((field) => field.group === group.id).map((field) => {
                const id = `${uid}-${field.key}`;
                const issue = issues.get(field.key);
                return (
                  <div className="field" key={field.key}>
                    <label htmlFor={id}>{field.label}</label>
                    <input
                      id={id}
                      type="number"
                      inputMode="numeric"
                      min={field.group === 'margin' || field.group === 'spacing' ? 0 : 1}
                      step={1}
                      value={drafts[field.key]}
                      aria-invalid={issue ? true : undefined}
                      aria-describedby={issue ? `${id}-error` : undefined}
                      onChange={(event) => setField(field.key, event.currentTarget.value)}
                    />
                    {issue ? (
                      <p className="field__hint field__hint--warn" id={`${id}-error`}>
                        {issue}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        <div className="calculator__actions">
          <button type="button" className="link-button" onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="button"
            disabled={!outcome.ok}
            onClick={() => void copy()}
          >
            Copy results
          </button>
        </div>

        <div className="calculator__result" aria-live="polite" aria-atomic="true">
          {outcome.ok ? (
            <>
              <p className="calculator__label">Frame dimensions</p>
              <p className="calculator__size">
                {formatDimension(outcome.value.frameWidth)} ×{' '}
                {formatDimension(outcome.value.frameHeight)} px
              </p>
              <p className="calculator__meta">
                Total frames: {outcome.value.totalFrames} · {input.columns} columns × {input.rows}{' '}
                rows
              </p>
              {outcome.value.fractional ? (
                <p className="field__hint field__hint--warn">
                  This grid does not divide into whole-pixel frames
                  {remainderNote ? ` (${remainderNote})` : ''}. Adjust the sheet size, margins,
                  spacing, or counts for exact cells.
                </p>
              ) : null}
            </>
          ) : (
            <p className="calculator__empty">Fix the highlighted fields to see the frame size.</p>
          )}
        </div>

        <p className="calculator__copy-status" aria-live="polite">
          {copyStatus}
        </p>
      </form>
    </section>
  );
}
