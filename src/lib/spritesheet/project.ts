import { scaleFrame } from './transform';
import type { SpriteProject } from './types';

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

  const frames = project.frames.map((frame, index) => ({
    ...scaleFrame(frame, scale),
    index,
  }));

  return {
    ...project,
    width: frames[0].width,
    height: frames[0].height,
    frames,
  };
}
