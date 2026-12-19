import { decompressFrames, parseGIF } from 'gifuct-js';
import { describe, expect, it } from 'vitest';
import { encodeGif } from '../src/lib/encoders/gif';
import type { SpriteProject } from '../src/lib/spritesheet/types';
import { solidFrame } from './helpers';

function project(frames: ReturnType<typeof solidFrame>[]): SpriteProject {
  return { width: 2, height: 2, frames, tags: [] };
}

describe('encodeGif', () => {
  it('writes a valid animated GIF with every frame', () => {
    const file = encodeGif(
      project([
        solidFrame(0, [255, 0, 0, 255]),
        solidFrame(1, [0, 255, 0, 255]),
        solidFrame(2, [0, 0, 255, 255]),
      ]),
    );

    expect(file.mimeType).toBe('image/gif');
    expect(file.name).toBe('animation.gif');

    const parsed = parseGIF(file.data);
    const frames = decompressFrames(parsed, true);
    expect(frames).toHaveLength(3);
    expect(parsed.lsd.width).toBe(2);
    expect(parsed.lsd.height).toBe(2);
  });

  it('keeps transparent pixels transparent', () => {
    const file = encodeGif(project([solidFrame(0, [255, 0, 0, 255]), solidFrame(1, [0, 0, 0, 0])]));

    const frames = decompressFrames(parseGIF(file.data), true);
    expect(frames).toHaveLength(2);
    // The second frame's patch is all-transparent.
    expect(frames[1].patch[3]).toBe(0);
  });

  it('never sends opaque art to the transparency slot in a small palette', () => {
    const data = new Uint8ClampedArray(102 * 4);
    for (let pixel = 0; pixel < 101; pixel++) {
      data.set(pixel === 100 ? [0, 0, 0, 255] : [255, 255, 255, 255], pixel * 4);
    }
    const frame = { index: 0, width: 102, height: 1, durationMs: 100, data };

    const file = encodeGif(project([frame]), { maxColors: 2 });
    const frames = decompressFrames(parseGIF(file.data), true);

    expect(frames[0].transparentIndex).toBe(0);
    for (let pixel = 0; pixel < 101; pixel++) {
      expect(frames[0].patch[pixel * 4 + 3], `pixel ${pixel}`).toBe(255);
    }
    expect(frames[0].patch[101 * 4 + 3]).toBe(0);
  });

  it('scales pixel art by whole numbers', () => {
    const file = encodeGif(project([solidFrame(0, [255, 0, 0, 255])]), { scale: 3 });
    const parsed = parseGIF(file.data);
    expect(parsed.lsd.width).toBe(6);
    expect(parsed.lsd.height).toBe(6);
  });

  it('rejects an empty project', () => {
    expect(() => encodeGif(project([]))).toThrow(/No frames/);
  });
});
