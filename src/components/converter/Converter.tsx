import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes, triggerDownload } from '../../lib/browser/download';
import { loadSheetFile } from '../../lib/browser/image';
import { detectGrid } from '../../lib/spritesheet/detect';
import { pingPongSequence } from '../../lib/spritesheet/sequence';
import { isEmptyFrame, sliceSheet } from '../../lib/spritesheet/slice';
import { buildRowTags } from '../../lib/spritesheet/tags';
import {
  type AnimationTag,
  DEFAULT_GRID,
  type GridSettings,
  type RgbaImage,
  type SpriteProject,
} from '../../lib/spritesheet/types';
import { cancelEncoding, encodeProject } from '../../lib/workers/client';
import type { ExportFormat } from '../../lib/workers/protocol';
import { AnimationPreview } from './AnimationPreview';
import { FrameStrip } from './FrameStrip';
import { NumberField, Toggle } from './fields';
import { DEFAULT_FORMAT, FORMATS, getFormat } from './formats';
import { SheetPreview } from './SheetPreview';

type ExportState =
  | { kind: 'idle' }
  | { kind: 'encoding'; progress: number; label?: string }
  | { kind: 'done'; url: string; name: string; size: number }
  | { kind: 'error'; message: string };

const MAX_GRID_FIELD = 256;

/** Bundled demo sheets and the settings each one reads best with. */
const SAMPLES = [
  { label: 'Try the slime', file: 'slime.png', columns: 4, rows: 2, fps: 12 },
  { label: 'Try Mira', file: 'mira-walk.png', columns: 5, rows: 5, fps: 24 },
] as const;

interface ConverterProps {
  initialFormat?: ExportFormat;
}

export default function Converter({ initialFormat = DEFAULT_FORMAT }: ConverterProps) {
  const [sheet, setSheet] = useState<RgbaImage | null>(null);
  const [grid, setGrid] = useState<GridSettings>(DEFAULT_GRID);
  const [fps, setFps] = useState(12);
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [scale, setScale] = useState(1);
  const [loop, setLoop] = useState(true);
  const [pingPong, setPingPong] = useState(false);
  const [quality, setQuality] = useState(90);
  const [background, setBackground] = useState('#ffffff');
  const [flicVariant, setFlicVariant] = useState<'flc' | 'fli'>('flc');
  const [rowTags, setRowTags] = useState('');
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(() => new Set());
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{
    message: string;
    tone: 'error' | 'info';
  } | null>(null);
  const [exportState, setExportState] = useState<ExportState>({ kind: 'idle' });
  const [hydrated, setHydrated] = useState(false);
  const lastUrlRef = useRef<string | null>(null);
  const activeFormat = getFormat(format);

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(
    () => () => {
      if (lastUrlRef.current) URL.revokeObjectURL(lastUrlRef.current);
    },
    [],
  );

  const loadFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setNotice(null);
    setLoading(true);
    try {
      const loaded = await loadSheetFile(file);
      const detected = detectGrid(loaded);
      setSheet(loaded);
      setGrid((current) => ({
        ...DEFAULT_GRID,
        // Run detection on load; when it cannot tell, keep the current grid.
        columns: detected.columns ?? current.columns,
        rows: detected.rows ?? current.rows,
      }));
      setExcluded(new Set());
      setExportState({ kind: 'idle' });
    } catch (error) {
      setNotice({
        message: error instanceof Error ? error.message : 'Could not load that image.',
        tone: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSample = useCallback(
    async (sample: (typeof SAMPLES)[number]) => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}samples/${sample.file}`);
        if (!response.ok) throw new Error('Sample sheet is unavailable.');
        const blob = await response.blob();
        await loadFile(new File([blob], sample.file, { type: blob.type || 'image/png' }));
        setGrid({ ...DEFAULT_GRID, columns: sample.columns, rows: sample.rows });
        setFps(sample.fps);
      } catch (error) {
        setNotice({
          message: error instanceof Error ? error.message : 'Could not load the sample.',
          tone: 'error',
        });
      }
    },
    [loadFile],
  );

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = event.clipboardData?.files?.[0];
      if (!file) return;
      event.preventDefault();
      void loadFile(file);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [loadFile]);

  // Dropping anywhere on the page should load the sheet, not navigate away
  // to the image file.
  useEffect(() => {
    const preventDefault = (event: DragEvent) => event.preventDefault();
    const handleDrop = (event: DragEvent) => {
      event.preventDefault();
      setDragging(false);
      const file = event.dataTransfer?.files?.[0];
      if (file) void loadFile(file);
    };
    window.addEventListener('dragover', preventDefault);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragover', preventDefault);
      window.removeEventListener('drop', handleDrop);
    };
  }, [loadFile]);

  const sliced = useMemo(() => {
    if (!sheet) return null;
    try {
      return {
        ok: true as const,
        // Duration is applied later: changing fps should not re-slice pixels.
        value: sliceSheet(sheet, { ...grid, skipEmpty: false, frameCount: null }),
      };
    } catch (error) {
      return {
        ok: false as const,
        message: error instanceof Error ? error.message : 'That grid is not valid.',
      };
    }
  }, [sheet, grid]);

  const visibleFrames = useMemo(() => {
    if (!sliced?.ok) return [];
    return sliced.value.frames.filter(
      (frame) => !excluded.has(frame.index) && !(grid.skipEmpty && isEmptyFrame(frame.data)),
    );
  }, [sliced, excluded, grid.skipEmpty]);

  const geometry = sliced?.ok ? sliced.value.geometry : null;

  const rowTagList = useMemo<AnimationTag[]>(() => {
    if (format !== 'aseprite' || !geometry) return [];
    return buildRowTags({
      names: rowTags,
      columns: geometry.columns,
      rows: geometry.rows,
      frameCount: visibleFrames.length,
      eligible: grid.order === 'row-major' && !grid.skipEmpty && excluded.size === 0,
    });
  }, [format, rowTags, geometry, grid.order, grid.skipEmpty, excluded.size, visibleFrames.length]);

  const stripFrames = useMemo(() => {
    if (!sliced?.ok) return [];
    return grid.skipEmpty
      ? sliced.value.frames.filter((frame) => !isEmptyFrame(frame.data))
      : sliced.value.frames;
  }, [sliced, grid.skipEmpty]);

  // Ping-pong mirrors the sequence for animated image formats; the preview
  // and every export read the same expanded list.
  const animationFrames = useMemo(
    () => (pingPong && activeFormat.hasPingPong ? pingPongSequence(visibleFrames) : visibleFrames),
    [visibleFrames, pingPong, activeFormat.hasPingPong],
  );

  const project = useMemo<SpriteProject | null>(() => {
    if (!sliced?.ok || animationFrames.length === 0) return null;
    const durationMs = Math.max(20, 1000 / Math.max(1, fps));
    return {
      width: sliced.value.geometry.frameWidth,
      height: sliced.value.geometry.frameHeight,
      frames: animationFrames.map((frame, index) => ({ ...frame, index, durationMs })),
      tags: rowTagList,
    };
  }, [sliced, animationFrames, rowTagList, fps]);

  const toggleFrame = useCallback((index: number) => {
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const handleExport = useCallback(async () => {
    if (!project) return;
    setExportState({ kind: 'encoding', progress: 0, label: 'Starting encoder…' });
    try {
      const result = await encodeProject(
        format,
        project,
        {
          scale,
          loop,
          quality: quality / 100,
          background: hexToRgb(background),
          flicVariant,
        },
        (progress, label) => {
          setExportState({ kind: 'encoding', progress, label });
        },
      );
      const blob = new Blob([result.data], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      if (lastUrlRef.current) URL.revokeObjectURL(lastUrlRef.current);
      lastUrlRef.current = url;
      setExportState({ kind: 'done', url, name: result.name, size: result.data.byteLength });
      triggerDownload(url, result.name);
    } catch (error) {
      if (error instanceof Error && error.message === 'Encoding cancelled.') {
        setExportState({ kind: 'idle' });
        return;
      }
      setExportState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Encoding failed.',
      });
    }
  }, [project, format, scale, loop, quality, background, flicVariant]);

  const frameCount = animationFrames.length;
  const busy = exportState.kind === 'encoding';
  const advancedChanges =
    [
      grid.marginTop,
      grid.marginBottom,
      grid.marginLeft,
      grid.marginRight,
      grid.spacingX,
      grid.spacingY,
    ].filter((value) => value !== 0).length + (grid.order !== 'row-major' ? 1 : 0);

  const detect = useCallback(() => {
    if (!sheet) return;
    const detected = detectGrid(sheet);
    if (detected.columns === null && detected.rows === null) {
      setNotice({
        message: 'Could not detect a grid from transparent gaps - set columns and rows manually.',
        tone: 'info',
      });
      return;
    }
    setGrid((current) => ({
      ...current,
      columns: detected.columns ?? current.columns,
      rows: detected.rows ?? current.rows,
    }));
    setNotice(null);
  }, [sheet]);
  return (
    <section
      className="converter"
      aria-label="Spritesheet converter"
      data-hydrated={hydrated ? 'true' : 'false'}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
    >
      {notice ? (
        <p
          className={`notice notice--${notice.tone}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.message}
        </p>
      ) : null}
      {!sheet ? (
        <div
          className={`dropzone ${dragging ? 'is-dragging' : ''} ${loading ? 'is-loading' : ''}`}
          aria-busy={loading}
        >
          <label className="dropzone__target">
            <input
              className="visually-hidden"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif"
              onChange={(event) => {
                void loadFile(event.currentTarget.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
            {loading ? <span className="dropzone__spinner" aria-hidden="true" /> : <SpriteMark />}
            <span className="dropzone__title" aria-live="polite">
              {loading ? 'Reading sheet…' : 'Drop a spritesheet here'}
            </span>
            <span className="dropzone__hint">
              click to browse, or paste an image anywhere on this page
            </span>
            <span className="dropzone__formats" aria-hidden="true">
              {['PNG', 'JPG', 'WebP', 'GIF', 'BMP', 'AVIF'].map((name) => (
                <span className="dropzone__format" key={name}>
                  {name}
                </span>
              ))}
            </span>
            <span className="dropzone__hint dropzone__hint--limit">
              Animated images use only the first frame.
            </span>
          </label>
          <div className="dropzone__footer">
            <div className="dropzone__samples">
              {SAMPLES.map((sample, index) => (
                <Fragment key={sample.file}>
                  {index > 0 ? <span aria-hidden="true">·</span> : null}
                  <button
                    type="button"
                    className="sample-button"
                    onClick={() => void loadSample(sample)}
                  >
                    {sample.label}
                  </button>
                </Fragment>
              ))}
            </div>
            <span className="dropzone__privacy">Runs locally · nothing is sent to a server</span>
          </div>
        </div>
      ) : (
        <div className="workspace">
          <div className="workspace__preview">
            <div className="panel panel--stage">
              <div className="panel__head">
                <h2>Sheet</h2>
                <span className="meta">
                  {sheet.width}×{sheet.height} px
                  {geometry ? ` · ${geometry.columns}×${geometry.rows} cells` : ''}
                </span>
                <button
                  type="button"
                  className="link-button panel__action"
                  onClick={() => {
                    setSheet(null);
                    setExportState({ kind: 'idle' });
                  }}
                >
                  Change sheet
                </button>
              </div>
              <SheetPreview
                sheet={sheet}
                geometry={geometry}
                order={grid.order}
                excluded={excluded}
                onToggle={toggleFrame}
              />
              <p className="field__hint">Click a cell or a frame below to include or exclude it.</p>
              {geometry && (geometry.remainderX > 0 || geometry.remainderY > 0) ? (
                <p className="field__hint field__hint--warn">
                  {geometry.remainderX}px left on the right, {geometry.remainderY}px at the bottom.
                  Adjust the grid or margins to use them.
                </p>
              ) : null}
              <AnimationPreview
                project={project}
                fps={fps}
                loop={activeFormat.hasLoop ? loop : true}
              />
              <FrameStrip frames={stripFrames} excluded={excluded} onToggle={toggleFrame} />
            </div>
          </div>

          <aside className="workspace__controls">
            <div className="panel">
              <div className="panel__head">
                <h2>Grid</h2>
                <button type="button" className="link-button" onClick={detect}>
                  Auto-detect
                </button>
              </div>

              <div className="field-row">
                <NumberField
                  label="Columns"
                  value={grid.columns}
                  min={1}
                  max={MAX_GRID_FIELD}
                  onChange={(columns) => setGrid((current) => ({ ...current, columns }))}
                />
                <NumberField
                  label="Rows"
                  value={grid.rows}
                  min={1}
                  max={MAX_GRID_FIELD}
                  onChange={(rows) => setGrid((current) => ({ ...current, rows }))}
                />
              </div>

              <p className="field__hint grid-size" aria-live="polite">
                Frame size:{' '}
                <strong>
                  {geometry
                    ? `${geometry.frameWidth} × ${geometry.frameHeight} px`
                    : 'set a valid grid'}
                </strong>
              </p>

              <Toggle
                label="Skip empty cells"
                hint="Leave fully transparent cells out of the animation."
                checked={grid.skipEmpty}
                onChange={(skipEmpty) => setGrid((current) => ({ ...current, skipEmpty }))}
              />

              {sliced && !sliced.ok ? (
                <p className="status status--error" role="alert">
                  {sliced.message}
                </p>
              ) : null}

              <details className="advanced">
                <summary>
                  <span>Advanced options</span>
                  <span className="advanced__hint">
                    {advancedChanges > 0 ? `${advancedChanges} changed` : 'margins, spacing, order'}
                  </span>
                </summary>
                <div className="advanced__body">
                  <div className="field-row">
                    <NumberField
                      label="Top margin"
                      value={grid.marginTop}
                      onChange={(marginTop) => setGrid((current) => ({ ...current, marginTop }))}
                    />
                    <NumberField
                      label="Bottom margin"
                      value={grid.marginBottom}
                      onChange={(marginBottom) =>
                        setGrid((current) => ({ ...current, marginBottom }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <NumberField
                      label="Left margin"
                      value={grid.marginLeft}
                      onChange={(marginLeft) => setGrid((current) => ({ ...current, marginLeft }))}
                    />
                    <NumberField
                      label="Right margin"
                      value={grid.marginRight}
                      onChange={(marginRight) =>
                        setGrid((current) => ({ ...current, marginRight }))
                      }
                    />
                  </div>
                  <div className="field-row">
                    <NumberField
                      label="X spacing"
                      value={grid.spacingX}
                      onChange={(spacingX) => setGrid((current) => ({ ...current, spacingX }))}
                    />
                    <NumberField
                      label="Y spacing"
                      value={grid.spacingY}
                      onChange={(spacingY) => setGrid((current) => ({ ...current, spacingY }))}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="order-select">Frame order</label>
                    <select
                      id="order-select"
                      value={grid.order}
                      onChange={(event) =>
                        setGrid((current) => ({
                          ...current,
                          order: event.currentTarget.value as GridSettings['order'],
                        }))
                      }
                    >
                      <option value="row-major">Row by row</option>
                      <option value="column-major">Column by column</option>
                    </select>
                  </div>
                </div>
              </details>
            </div>

            <div className="panel">
              <div className="panel__head">
                <h2>Export</h2>
                <span className="meta">.{activeFormat.extension}</span>
              </div>

              <div className="field">
                <label htmlFor="format-select">Format</label>
                <select
                  id="format-select"
                  value={format}
                  onChange={(event) => setFormat(event.currentTarget.value as ExportFormat)}
                >
                  {(['Animated images', 'Animation projects', 'Frame images'] as const).map(
                    (group) => (
                      <optgroup key={group} label={group}>
                        {FORMATS.filter((entry) => entry.group === group).map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.label} (.{entry.extension})
                          </option>
                        ))}
                      </optgroup>
                    ),
                  )}
                </select>
                <p className="field__hint">{activeFormat.description}</p>
              </div>

              <div className="field-row">
                <NumberField
                  label="Speed"
                  suffix="fps"
                  value={fps}
                  min={1}
                  max={60}
                  onChange={setFps}
                />
                <NumberField
                  label="Scale"
                  suffix="×"
                  value={scale}
                  min={1}
                  max={8}
                  onChange={setScale}
                />
              </div>

              {activeFormat.hasLoop ? (
                <div className="playback-options">
                  <Toggle
                    label="Loop"
                    hint="Repeat the animation when it ends."
                    checked={loop}
                    onChange={setLoop}
                  />
                  {activeFormat.hasPingPong ? (
                    <Toggle
                      label="Ping-pong"
                      hint="Play forward, then backward (1 2 3 2)."
                      checked={pingPong}
                      onChange={setPingPong}
                    />
                  ) : null}
                </div>
              ) : null}

              {activeFormat.hasQuality ? (
                <NumberField
                  label="Quality"
                  suffix="%"
                  value={quality}
                  min={1}
                  max={100}
                  onChange={setQuality}
                />
              ) : null}

              {activeFormat.needsBackground ? (
                <div className="field">
                  <label htmlFor="background-color">Background</label>
                  <div className="color-control">
                    <input
                      id="background-color"
                      type="color"
                      value={background}
                      onChange={(event) => setBackground(event.currentTarget.value)}
                    />
                    <span className="color-control__value">{background.toUpperCase()}</span>
                  </div>
                  <p className="field__hint">
                    Used for transparent pixels in formats without alpha.
                  </p>
                </div>
              ) : null}

              {format === 'flic' ? (
                <div className="field">
                  <label htmlFor="flic-variant">FLIC variant</label>
                  <select
                    id="flic-variant"
                    value={flicVariant}
                    onChange={(event) => setFlicVariant(event.currentTarget.value as 'flc' | 'fli')}
                  >
                    <option value="flc">FLC - any size (.flc)</option>
                    <option value="fli">FLI - 320×200 (.fli)</option>
                  </select>
                  <p className="field__hint">FLI centers smaller frames on a 320×200 canvas.</p>
                </div>
              ) : null}

              {format === 'aseprite' ? (
                <div className="field">
                  <label htmlFor="row-tags">Row tag names</label>
                  <input
                    id="row-tags"
                    type="text"
                    value={rowTags}
                    onChange={(event) => setRowTags(event.currentTarget.value)}
                    placeholder="idle, walk, jump"
                  />
                  <p className="field__hint">
                    One tag per row, comma separated. Leave blank for none.
                  </p>
                </div>
              ) : null}

              <div className="export-actions">
                <div className="export-summary">
                  <span>
                    {frameCount} frame{frameCount === 1 ? '' : 's'}
                    {geometry ? ` · ${geometry.frameWidth}×${geometry.frameHeight}px` : ''}
                  </span>
                  {excluded.size > 0 ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setExcluded(new Set())}
                    >
                      Include all
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="button button--full"
                  disabled={!project || busy}
                  onClick={() => void handleExport()}
                >
                  {busy ? 'Encoding…' : activeFormat.buttonLabel(frameCount)}
                </button>

                {exportState.kind === 'encoding' ? (
                  <div className="progress-wrap">
                    <div
                      className="progress"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(exportState.progress * 100)}
                    >
                      <div
                        className="progress__bar"
                        style={{ width: `${Math.round(exportState.progress * 100)}%` }}
                      />
                    </div>
                    <div className="progress-foot">
                      <p className="status" aria-live="polite">
                        {exportState.label ?? 'Encoding…'}
                      </p>
                      <button type="button" className="link-button" onClick={cancelEncoding}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}

                {exportState.kind === 'done' ? (
                  <p className="status status--ok" aria-live="polite">
                    Saved {exportState.name} · {formatBytes(exportState.size)}.{' '}
                    <a href={exportState.url} download={exportState.name}>
                      Download again
                    </a>
                  </p>
                ) : null}

                {exportState.kind === 'error' ? (
                  <p className="status status--error" role="alert">
                    {exportState.message}
                  </p>
                ) : null}
              </div>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}

function SpriteMark() {
  return (
    <svg className="dropzone__mark" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <rect x="1" y="1" width="42" height="42" rx="11" fill="#fff" stroke="currentColor" />
      <rect x="9" y="9" width="12" height="12" rx="1.5" fill="currentColor" />
      <rect x="23" y="9" width="12" height="12" rx="1.5" fill="currentColor" opacity=".35" />
      <rect x="9" y="23" width="12" height="12" rx="1.5" fill="currentColor" opacity=".35" />
      <rect x="23" y="23" width="12" height="12" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function hexToRgb(hex: string): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) return [255, 255, 255];
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
