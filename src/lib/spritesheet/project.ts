import { scaleFrame } from './transform';
import type { SpriteProject } from './types';

/**
 * Ceiling for the scaled animation, across every frame. Scaling multiplies
 * both axes, so a large sheet at 8x would otherwise ask for gigabytes.
 */
export const MAX_SCALED_PIXELS = 32_000_000;

/**
 * Scale every frame and keep the project canvas size in sync.
 *
 * Encoders read both the project dimensions and the frame dimensions, so
 * they must never disagree after a scale factor is applied.
 */
export function prepareProject(project: SpriteProject, scale: number): SpriteProject {
  if (project.frames.length === 0) {
    throw new Error('No frames to encode.');
  }
  if (!Number.isFinite(scale) || scale < 1) {
    throw new Error('Scale must be a number of at least 1.');
  }

  const first = project.frames[0];
  for (const frame of project.frames) {
    if (frame.width !== first.width || frame.height !== first.height) {
      throw new Error('Every frame must be the same size.');
    }
  }

  const factor = Math.max(1, Math.floor(scale));
  const scaledPixels = first.width * factor * (first.height * factor) * project.frames.length;
  if (!Number.isSafeInteger(scaledPixels) || scaledPixels > MAX_SCALED_PIXELS) {
    const megapixels = (scaledPixels / 1_000_000).toFixed(1);
    throw new Error(
      `This export would be ${megapixels} megapixels after scaling. The limit is ${
        MAX_SCALED_PIXELS / 1_000_000
      } megapixels. Lower the scale or use a smaller grid.`,
    );
  }

  const frames = project.frames.map((frame, index) => ({
    ...scaleFrame(frame, factor),
    index,
  }));

  return {
    ...project,
    width: frames[0].width,
    height: frames[0].height,
    frames,
  };
}
