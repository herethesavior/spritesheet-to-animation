import type { Frame } from '../spritesheet/types';

/** Nearest-neighbor scale, keeping pixel art crisp. */
export function scaleFrame(frame: Frame, scale: number): Frame {
  const factor = Math.max(1, Math.floor(scale));
  if (factor === 1) return frame;

  const width = frame.width * factor;
  const height = frame.height * factor;
  const data = new Uint8ClampedArray(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcY = Math.floor(y / factor);
    for (let x = 0; x < width; x++) {
      const srcX = Math.floor(x / factor);
      const src = (srcY * frame.width + srcX) * 4;
      const dst = (y * width + x) * 4;
      data[dst] = frame.data[src];
      data[dst + 1] = frame.data[src + 1];
      data[dst + 2] = frame.data[src + 2];
      data[dst + 3] = frame.data[src + 3];
    }
  }

  return { ...frame, width, height, data };
}
