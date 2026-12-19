import { describe, expect, it } from 'vitest';
import {
  frameChunks,
  muxAnimatedWebp,
  parseWebp,
  type WebpFrame,
} from '../src/lib/encoders/animated-webp';
import { parseAnimatedWebp } from './decoders/animated-webp';

function frames(): WebpFrame[] {
  return [
    {
      chunks: [{ type: 'VP8L', data: new Uint8Array([0x2f, 1, 2, 3]) }],
      file: new Uint8Array(),
      durationMs: 83,
    },
    {
      chunks: [
        { type: 'ALPH', data: new Uint8Array([9, 9]) },
        { type: 'VP8 ', data: new Uint8Array([1, 2, 3]) },
      ],
      file: new Uint8Array(),
      durationMs: 167,
    },
  ];
}

/** A still WebP with the given payload chunks, assembled the way encoders do. */
function stillWebp(chunks: { type: string; data: Uint8Array }[]): Uint8Array {
  const parts: number[] = [];
  for (const chunk of chunks) {
    parts.push(...[...chunk.type].map((char) => char.charCodeAt(0)));
    const size = chunk.data.length;
    parts.push(size & 255, (size >>> 8) & 255, (size >>> 16) & 255, (size >>> 24) & 255);
    parts.push(...chunk.data);
    if (size % 2) parts.push(0);
  }
  const size = 4 + parts.length;
  return new Uint8Array([
    0x52,
    0x49,
    0x46,
    0x46,
    size & 255,
    (size >>> 8) & 255,
    (size >>> 16) & 255,
    (size >>> 24) & 255,
    0x57,
    0x45,
    0x42,
    0x50,
    ...parts,
  ]);
}

describe('parseWebp', () => {
  it('reads the chunks of a still WebP', () => {
    const chunks = parseWebp(stillWebp([{ type: 'VP8L', data: new Uint8Array([1, 2]) }]));
    expect(chunks.map((chunk) => chunk.type)).toEqual(['VP8L']);
  });

  it('rejects data that is not a WebP', () => {
    expect(() => parseWebp(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))).toThrow();
  });

  it('keeps only the picture chunks of a still file', () => {
    const file = stillWebp([
      { type: 'VP8X', data: new Uint8Array(10) },
      { type: 'ALPH', data: new Uint8Array([1]) },
      { type: 'VP8 ', data: new Uint8Array([2, 3]) },
      { type: 'EXIF', data: new Uint8Array([4]) },
    ]);
    expect(frameChunks(file).map((chunk) => chunk.type)).toEqual(['ALPH', 'VP8 ']);
  });
});

describe('muxAnimatedWebp', () => {
  it('assembles a well-formed animated container', () => {
    const bytes = muxAnimatedWebp(frames(), 32, 24);
    const parsed = parseAnimatedWebp(bytes);

    expect(parsed.animation).toBe(true);
    expect(parsed.alpha).toBe(true);
    expect(parsed.canvasWidth).toBe(32);
    expect(parsed.canvasHeight).toBe(24);
    expect(parsed.loopCount).toBe(0);
    expect(parsed.frames).toHaveLength(2);
    expect(parsed.frames[0]).toMatchObject({ width: 32, height: 24, durationMs: 83 });
    expect(parsed.frames[1]).toMatchObject({ width: 32, height: 24, durationMs: 167 });
    expect(parsed.frames[0].subchunks).toEqual(['VP8L']);
    expect(parsed.frames[1].subchunks).toEqual(['ALPH', 'VP8 ']);
    expect(parsed.riffSize).toBe(parsed.fileSize - 8);
    expect(parsed.fileSize % 2).toBe(0);
  });

  it('writes a single play when looping is off', () => {
    const parsed = parseAnimatedWebp(muxAnimatedWebp(frames(), 8, 8, { loop: false }));
    expect(parsed.loopCount).toBe(1);
  });

  it('rejects an empty frame list', () => {
    expect(() => muxAnimatedWebp([], 8, 8)).toThrow();
  });

  it('rejects a canvas that does not fit the 24-bit size fields', () => {
    expect(() => muxAnimatedWebp(frames(), 0x1000001, 8)).toThrow(/too large/);
    expect(() => muxAnimatedWebp(frames(), 8, 0x1000001)).toThrow(/too large/);
  });
});
