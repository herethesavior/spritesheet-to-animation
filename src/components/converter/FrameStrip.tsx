import { useEffect, useRef } from 'react';
import type { Frame } from '../../lib/spritesheet/types';

interface FrameStripProps {
  frames: Frame[];
  excluded: ReadonlySet<number>;
  /** Cell currently shown in the animation preview, or null to not highlight. */
  highlightCell: number | null;
  onToggle: (index: number) => void;
  limit?: number;
}

function FrameThumb({ frame }: { frame: Frame }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Keep thumbnails small in memory even when frames are large.
    const maxSide = 48;
    const factor = Math.min(1, maxSide / Math.max(frame.width, frame.height));
    const width = Math.max(1, Math.round(frame.width * factor));
    const height = Math.max(1, Math.round(frame.height * factor));

    canvas.width = width;
    canvas.height = height;

    const source = document.createElement('canvas');
    source.width = frame.width;
    source.height = frame.height;
    const sourceContext = source.getContext('2d');
    const context = canvas.getContext('2d');
    if (!sourceContext || !context) return;

    sourceContext.putImageData(
      new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height),
      0,
      0,
    );
    context.imageSmoothingEnabled = false;
    context.drawImage(source, 0, 0, width, height);
  }, [frame]);

  return <canvas ref={canvasRef} className="frame-chip__canvas" />;
}

/** Scrollable list of every cell. Clicking one includes or excludes it. */
export function FrameStrip({
  frames,
  excluded,
  highlightCell,
  onToggle,
  limit = 64,
}: FrameStripProps) {
  if (frames.length === 0) return null;

  const shown = frames.slice(0, limit);

  return (
    <div className="frame-strip-wrap">
      <fieldset className="frame-strip">
        <legend className="visually-hidden">Frames</legend>
        {shown.map((frame) => {
          const included = !excluded.has(frame.index);
          const isCurrent = included && highlightCell !== null && frame.index === highlightCell;
          return (
            <button
              key={frame.index}
              type="button"
              className={isCurrent ? 'frame-chip is-current' : 'frame-chip'}
              aria-label={`Frame ${frame.index + 1}`}
              aria-pressed={included}
              aria-current={isCurrent || undefined}
              title={`Frame ${frame.index + 1}: ${included ? 'click to exclude' : 'click to include'}`}
              onClick={() => onToggle(frame.index)}
            >
              <span className="frame-chip__thumb checkerboard">
                <FrameThumb frame={frame} />
              </span>
              <span>{frame.index + 1}</span>
            </button>
          );
        })}
      </fieldset>
      {frames.length > limit ? (
        <p className="field__hint">
          Showing the first {limit} of {frames.length} frames.
        </p>
      ) : null}
    </div>
  );
}
