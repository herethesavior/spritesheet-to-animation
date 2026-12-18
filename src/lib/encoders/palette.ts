import { quantize } from 'gifenc';
import type { Frame } from '../spritesheet/types';

/** Pixels sampled when building a palette. Keeps memory bounded on big sheets. */
const MAX_SAMPLES = 1_500_000;

export interface SharedPaletteOptions {
  maxColors?: number;
  format?: 'rgb565' | 'rgb444' | 'rgba4444';
  oneBitAlpha?: boolean;
}

/**
 * Build one palette for a whole animation.
 *
 * A shared palette avoids the color flicker you get when every frame is
 * quantized independently.
 */
export function buildSharedPalette(
  frames: Frame[],
  options: SharedPaletteOptions = {},
): number[][] {
  const maxColors = options.maxColors ?? 256;
  const format = options.format ?? 'rgba4444';
  const totalPixels = frames.reduce((sum, frame) => sum + frame.width * frame.height, 0);
  const step = Math.max(1, Math.ceil(totalPixels / MAX_SAMPLES));

  const quantizeOptions = {
    format,
    oneBitAlpha: options.oneBitAlpha ?? format === 'rgba4444',
  };

  if (step === 1) {
    const all = new Uint8ClampedArray(totalPixels * 4);
    let offset = 0;
    for (const frame of frames) {
      all.set(frame.data, offset);
      offset += frame.data.length;
    }
    return quantize(all, maxColors, quantizeOptions);
  }

  const sampled = new Uint8ClampedArray(Math.ceil(totalPixels / step) * 4);
  let destination = 0;
  let seen = 0;
  for (const frame of frames) {
    for (let pixel = 0; pixel < frame.data.length; pixel += 4) {
      if (seen % step === 0) {
        sampled[destination++] = frame.data[pixel];
        sampled[destination++] = frame.data[pixel + 1];
        sampled[destination++] = frame.data[pixel + 2];
        sampled[destination++] = frame.data[pixel + 3];
      }
      seen++;
    }
  }

  return quantize(sampled.subarray(0, destination), maxColors, quantizeOptions);
}
