import { applyPalette, GIFEncoder } from 'gifenc';
import { scaleFrame } from '../spritesheet/transform';
import type { Frame, SpriteProject } from '../spritesheet/types';
import { buildSharedPalette } from './palette';
import { assertFrames, type EncodedFile, type ProgressFn } from './types';

export interface GifOptions {
  /** Integer nearest-neighbor scale. */
  scale?: number;
  /** Palette size, 2-256. */
  maxColors?: number;
  loop?: boolean;
  onProgress?: ProgressFn;
}

/** True when a pixel is transparent enough that GIF must drop it. */
function hasMostlyTransparentPixel(frames: Frame[]): boolean {
  for (const frame of frames) {
    for (let offset = 3; offset < frame.data.length; offset += 4) {
      if (frame.data[offset] < 128) return true;
    }
  }
  return false;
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

  const paletteInput = frames;
  const needsTransparency = hasMostlyTransparentPixel(paletteInput);
  // Reserve one palette slot for transparency so a transparent index always
  // exists, even when the quantizer merges every transparent pixel away.
  let palette = buildSharedPalette(paletteInput, {
    maxColors: needsTransparency ? Math.max(2, maxColors - 1) : maxColors,
  });
  let transparentIndex = palette.findIndex((color) => (color[3] ?? 255) === 0);
  if (needsTransparency && transparentIndex < 0) {
    palette = [...palette, [0, 0, 0, 0]];
    transparentIndex = palette.length - 1;
  }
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
