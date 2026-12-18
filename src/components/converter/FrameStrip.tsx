import { useEffect, useRef } from 'react';
import type { Frame } from '../../lib/spritesheet/types';

interface FrameStripProps {
  frames: Frame[];
  excluded: ReadonlySet<number>;
  onToggle: (index: number) => void;
  limit?: number;
}

function FrameThumb({ frame }: { frame: Frame }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = frame.width;
    canvas.height = frame.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.putImageData(
      new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height),
      0,
      0,
    );
  }, [frame]);

  return <canvas ref={canvasRef} className="frame-chip__canvas" />;
}

/** Scrollable list of every cell. Clicking one includes or excludes it. */
export function FrameStrip({ frames, excluded, onToggle, limit = 64 }: FrameStripProps) {
  if (frames.length === 0) return null;

  const shown = frames.slice(0, limit);

  return (
    <div className="frame-strip-wrap">
      <fieldset className="frame-strip">
        <legend className="visually-hidden">Frames</legend>
        {shown.map((frame) => {
          const included = !excluded.has(frame.index);
          return (
            <button
              key={frame.index}
              type="button"
              className="frame-chip"
              aria-pressed={included}
              title={`Frame ${frame.index + 1}: ${included ? 'click to exclude' : 'click to include'}`}
              onClick={() => onToggle(frame.index)}
            >
              <FrameThumb frame={frame} />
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
