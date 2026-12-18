import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { scaleFrame } from '../spritesheet/transform';
import type { Frame, SpriteProject } from '../spritesheet/types';
import { assertFrames, type EncodedFile, type ProgressFn } from './types';

export interface GifOptions {
  /** Integer nearest-neighbor scale. */
  scale?: number;
  /** Palette size, 2-256. */
  maxColors?: number;
  loop?: boolean;
  onProgress?: ProgressFn;
}

/** Pixels sampled when building the shared palette. Keeps memory bounded. */
const MAX_PALETTE_SAMPLES = 1_500_000;

/**
 * Build one palette for every frame. A shared palette avoids the color
 * flicker you get when each frame quantizes independently.
 */
function buildSharedPalette(frames: Frame[], maxColors: number): number[][] {
  const totalPixels = frames.reduce((sum, frame) => sum + frame.width * frame.height, 0);
  const step = Math.max(1, Math.ceil(totalPixels / MAX_PALETTE_SAMPLES));

  if (step === 1) {
    const all = new Uint8ClampedArray(totalPixels * 4);
    let offset = 0;
    for (const frame of frames) {
      all.set(frame.data, offset);
      offset += frame.data.length;
    }
    return quantize(all, maxColors, { format: 'rgba4444', oneBitAlpha: true });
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

  return quantize(sampled.subarray(0, destination), maxColors, {
    format: 'rgba4444',
    oneBitAlpha: true,
  });
}

/**
 * Encode the project as an animated GIF.
 *
 * Delays are carried from frame to frame so a loop keeps its total
 * duration after GIF's 10 ms rounding.
 */
export function encodeGif(project: SpriteProject, options: GifOptions = {}): EncodedFile {
  assertFrames(project.frames);
  const scale = Math.max(1, Math.floor(options.scale ?? 1));
  const maxColors = Math.min(256, Math.max(2, Math.floor(options.maxColors ?? 256)));
  const frames = project.frames.map((frame) => scaleFrame(frame, scale));
  const width = frames[0].width;
  const height = frames[0].height;

  const palette = buildSharedPalette(frames, maxColors);
  const transparentIndex = palette.findIndex((color) => color.length > 3 && color[3] === 0);
  const hasTransparency = transparentIndex >= 0;

  const gif = GIFEncoder();
  let carryMs = 0;

  frames.forEach((frame, index) => {
    const indexed = applyPalette(frame.data, palette, 'rgba4444');

    // GIF transparency is 1-bit: force every mostly-transparent pixel to the
    // transparent palette entry instead of its nearest opaque color.
    if (hasTransparency) {
      for (let pixel = 0; pixel < indexed.length; pixel++) {
        if (frame.data[pixel * 4 + 3] < 128) indexed[pixel] = transparentIndex;
      }
    }

    const exactDelay = frame.durationMs + carryMs;
    const roundedDelay = Math.max(20, Math.round(exactDelay / 10) * 10);
    carryMs = exactDelay - roundedDelay;

    gif.writeFrame(indexed, width, height, {
      palette: index === 0 ? palette : undefined,
      delay: roundedDelay,
      repeat: options.loop === false ? -1 : 0,
      transparent: hasTransparency,
      transparentIndex: hasTransparency ? transparentIndex : 0,
      dispose: hasTransparency ? 2 : -1,
    });

    options.onProgress?.(
      (index + 1) / frames.length,
      `Encoding frame ${index + 1} of ${frames.length}`,
    );
  });

  gif.finish();

  return {
    name: 'animation.gif',
    mimeType: 'image/gif',
    data: gif.bytes(),
  };
}
