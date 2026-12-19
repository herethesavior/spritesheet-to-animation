import { describe, expect, it } from 'vitest';
import { encodeAseprite } from '../src/lib/encoders/aseprite';
import type { SpriteProject } from '../src/lib/spritesheet/types';
import { decodeAseprite } from './decoders/ase';
import { solidFrame } from './helpers';

function project(): SpriteProject {
  return {
    width: 2,
    height: 2,
    frames: [
      { ...solidFrame(0, [255, 0, 0, 255]), durationMs: 100 },
      { ...solidFrame(1, [0, 255, 0, 128]), durationMs: 150 },
      { ...solidFrame(2, [0, 0, 255, 255]), durationMs: 90 },
    ],
    tags: [
      { name: 'idle', from: 0, to: 1, direction: 'forward' },
      { name: 'blink', from: 2, to: 2, direction: 'pingpong' },
    ],
  };
}

describe('encodeAseprite', () => {
  it('writes a file an independent parser can read back', () => {
    const file = encodeAseprite(project());
    const decoded = decodeAseprite(file.data);

    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.frames.map((frame) => frame.durationMs)).toEqual([100, 150, 90]);
    expect(decoded.layers).toEqual(['Frames']);
  });

  it('preserves every pixel and alpha value', () => {
    const source = project();
    const decoded = decodeAseprite(encodeAseprite(source).data);

    source.frames.forEach((frame, index) => {
      expect([...decoded.frames[index].pixels]).toEqual([...frame.data]);
    });
  });

  it('writes tags with names and directions', () => {
    const decoded = decodeAseprite(encodeAseprite(project()).data);
    expect(decoded.tags).toEqual([
      { name: 'idle', from: 0, to: 1, direction: 0 },
      { name: 'blink', from: 2, to: 2, direction: 2 },
    ]);
  });

  it('rejects an empty project', () => {
    expect(() => encodeAseprite({ width: 2, height: 2, frames: [], tags: [] })).toThrow(
      /No frames/,
    );
  });

  it('rejects a tag name that does not fit the 16-bit length field', () => {
    const source = project();
    source.tags = [{ name: 'x'.repeat(0x10000), from: 0, to: 0, direction: 'forward' }];
    expect(() => encodeAseprite(source)).toThrow(/too long/);
  });
});
