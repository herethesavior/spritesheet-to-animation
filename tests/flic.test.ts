import { describe, expect, it } from 'vitest';
import { encodeByteRun, encodeFlic } from '../src/lib/encoders/flic';
import type { SpriteProject } from '../src/lib/spritesheet/types';
import { decodeFlic } from './decoders/flic';
import { makeImage } from './helpers';

const COLORS: [number, number, number, number][] = [
  [255, 0, 0, 255],
  [0, 255, 0, 255],
  [0, 0, 255, 255],
  [255, 255, 0, 255],
];

function project(): SpriteProject {
  return {
    width: 8,
    height: 6,
    frames: [0, 1].map((index) => ({
      index,
      width: 8,
      height: 6,
      durationMs: 100,
      data: makeImage(8, 6, (x, y) => COLORS[(x + y + index) % COLORS.length]).data,
    })),
    tags: [],
  };
}

function expectApprox(actual: Uint8ClampedArray, expected: Uint8ClampedArray, tolerance = 12) {
  expect(actual.length).toBe(expected.length);
  for (let index = 0; index < actual.length; index += 4) {
    for (let channel = 0; channel < 3; channel++) {
      expect(Math.abs(actual[index + channel] - expected[index + channel])).toBeLessThanOrEqual(
        tolerance,
      );
    }
    expect(actual[index + 3]).toBe(255);
  }
}

describe('encodeByteRun', () => {
  it('round-trips through a reference decoder', () => {
    const line = Uint8Array.from([1, 1, 1, 1, 2, 3, 4, 4, 5, 250, 250, 250]);
    const encoded = encodeByteRun(line);

    const decoded: number[] = [];
    let offset = 0;
    while (offset < encoded.data.length) {
      const count = new Int8Array([encoded.data[offset++]])[0];
      if (count >= 0) {
        const value = encoded.data[offset++];
        for (let n = 0; n < count; n++) decoded.push(value);
      } else {
        for (let n = 0; n < -count; n++) decoded.push(encoded.data[offset++]);
      }
    }

    expect(decoded).toEqual([...line]);
  });
});

describe('encodeFlic', () => {
  it('writes a decodable FLC with every frame', () => {
    const source = project();
    const decoded = decodeFlic(encodeFlic(source).data);

    expect(decoded.type).toBe(0xaf12);
    expect(decoded.width).toBe(8);
    expect(decoded.height).toBe(6);
    expect(decoded.frames).toHaveLength(2);
    expectApprox(decoded.frames[0], source.frames[0].data);
    expectApprox(decoded.frames[1], source.frames[1].data);
  });

  it('writes a classic 320x200 FLI when asked', () => {
    const decoded = decodeFlic(encodeFlic(project(), { variant: 'fli' }).data);

    expect(decoded.type).toBe(0xaf11);
    expect(decoded.width).toBe(320);
    expect(decoded.height).toBe(200);
    expect(decoded.frames).toHaveLength(2);
  });

  it('refuses FLI when a frame is larger than 320x200', () => {
    const big: SpriteProject = {
      width: 400,
      height: 10,
      frames: [
        {
          index: 0,
          width: 400,
          height: 10,
          durationMs: 100,
          data: new Uint8ClampedArray(400 * 10 * 4),
        },
      ],
      tags: [],
    };
    expect(() => encodeFlic(big, { variant: 'fli' })).toThrow(/320x200/);
  });
});
