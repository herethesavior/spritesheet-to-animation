import { useEffect, useRef, useState } from 'react';
import type { SpriteProject } from '../../lib/spritesheet/types';

interface AnimationPreviewProps {
  project: SpriteProject | null;
  fps: number;
  /** When false, playback stops on the last frame instead of wrapping. */
  loop?: boolean;
}

/** Plays the extracted frames at the chosen speed. */
export function AnimationPreview({ project, fps, loop = true }: AnimationPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const frameCount = project?.frames.length ?? 0;

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false);
  }, []);

  useEffect(() => {
    if (!playing || frameCount < 2) return;
    // A non-looping animation holds its last frame and offers replay.
    if (!loop && index >= frameCount - 1) {
      setPlaying(false);
      return;
    }
    const delay = Math.max(20, 1000 / Math.max(1, fps));
    const timer = window.setTimeout(() => {
      setIndex((current) => {
        const next = current + 1;
        if (next < frameCount) return next;
        return loop ? 0 : current;
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, fps, frameCount, loop, index]);

  const togglePlayback = () => {
    if (!playing && !loop && index >= frameCount - 1) setIndex(0);
    setPlaying((value) => !value);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const frame = project?.frames[Math.min(index, frameCount - 1)];
    if (!canvas || !frame) return;

    canvas.width = frame.width;
    canvas.height = frame.height;

    // Fit a 200px box: whole-number scaling while it fits, then shrink
    // proportionally. Setting both CSS dimensions keeps the aspect ratio.
    const fit = Math.min(200 / frame.width, 200 / frame.height);
    const factor = fit >= 1 ? Math.floor(fit) : fit;
    canvas.style.width = `${Math.max(1, Math.round(frame.width * factor))}px`;
    canvas.style.height = `${Math.max(1, Math.round(frame.height * factor))}px`;

    const context = canvas.getContext('2d');
    if (!context) return;
    context.putImageData(
      new ImageData(new Uint8ClampedArray(frame.data), frame.width, frame.height),
      0,
      0,
    );
  }, [project, index, frameCount]);

  if (!project || frameCount === 0) {
    return (
      <div className="anim-stage">
        <p className="anim-stage__empty">No frames selected.</p>
      </div>
    );
  }

  const frame = project.frames[0];
  return (
    <div className="anim">
      <div className="anim-stage">
        <div className="anim-stage__mat checkerboard">
          <canvas
            ref={canvasRef}
            className="anim-stage__canvas"
            aria-label="Animation preview"
            role="img"
          />
        </div>
      </div>
      <div className="anim__bar">
        <button
          type="button"
          className="icon-button"
          onClick={togglePlayback}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
              <rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 1.5 12 7 3 12.5Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <span className="anim__meta">
          Frame {Math.min(index + 1, frameCount)} / {frameCount}
        </span>
        <span className="anim__meta">
          {frame.width}×{frame.height} px
        </span>
        <span className="anim__meta">{fps} fps</span>
      </div>
    </div>
  );
}
