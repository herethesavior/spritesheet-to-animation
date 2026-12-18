import { describe, expect, it } from 'vitest';
import { encodeBmp } from '../src/lib/encoders/bmp';
import { encodeQoi } from '../src/lib/encoders/qoi';
import { encodeTga } from '../src/lib/encoders/tga';
import type { Frame } from '../src/lib/spritesheet/types';
import { decodeBmp } from './decoders/bmp';
import { decodeQoi } from './decoders/qoi';
import { decodeTga } from './decoders/tga';
import { makeImage } from './helpers';

const frame: Frame = {
  index: 0,
  width: 5,
  height: 4,
  durationMs: 100,
  data: makeImage(5, 4, (x, y) => {
    if (x === 0 && y === 0) return [0, 0, 0, 0];
    const n = x + y * 5;
    return [(n * 13) % 256, (n * 29) % 256, (n * 47) % 256, n % 3 === 0 ? 128 : 255];
  }).data,
};

describe('BMP', () => {
  it('round-trips pixels with alpha', () => {
    const file = encodeBmp(frame);
    const decoded = decodeBmp(file.data);
    expect(decoded.width).toBe(5);
    expect(decoded.height).toBe(4);
    expect(decoded.bitsPerPixel).toBe(32);
    expect([...decoded.data]).toEqual([...frame.data]);
  });

  it('can composite onto an opaque background', () => {
    const file = encodeBmp(frame, { alpha: false, background: [255, 0, 255] });
    const decoded = decodeBmp(file.data);
    expect(decoded.bitsPerPixel).toBe(24);
    expect(decoded.data[3]).toBe(255);
  });
});

describe('TGA', () => {
  it('round-trips pixels with alpha', () => {
    const file = encodeTga(frame);
    const decoded = decodeTga(file.data);
    expect(decoded.width).toBe(5);
    expect(decoded.height).toBe(4);
    expect([...decoded.data]).toEqual([...frame.data]);
  });
});

describe('QOI', () => {
  it('round-trips pixels losslessly', () => {
    const file = encodeQoi(frame);
    const decoded = decodeQoi(file.data);
    expect(decoded.width).toBe(5);
    expect(decoded.height).toBe(4);
    expect(decoded.channels).toBe(4);
    expect([...decoded.data]).toEqual([...frame.data]);
  });

  it('uses three channels when fully opaque', () => {
    const opaque: Frame = {
      ...frame,
      data: makeImage(5, 4, (x, y) => [x * 10, y * 10, 100, 255]).data,
    };
    const decoded = decodeQoi(encodeQoi(opaque).data);
    expect(decoded.channels).toBe(3);
    expect([...decoded.data]).toEqual([...opaque.data]);
  });

  it('handles long runs of the same pixel', () => {
    const flat: Frame = {
      ...frame,
      width: 16,
      height: 1,
      data: makeImage(16, 1, () => [10, 20, 30, 255]).data,
    };
    const decoded = decodeQoi(encodeQoi(flat).data);
    expect([...decoded.data]).toEqual([...flat.data]);
  });
});
