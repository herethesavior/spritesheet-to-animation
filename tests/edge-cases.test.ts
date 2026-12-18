import { inflateSync } from 'node:zlib';
import { decompressFrames, parseGIF } from 'gifuct-js';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { encodeAseprite } from '../src/lib/encoders/aseprite';
import { encodeBmp } from '../src/lib/encoders/bmp';
import { encodeFlic } from '../src/lib/encoders/flic';
import { encodeGif } from '../src/lib/encoders/gif';
import { encodeIco } from '../src/lib/encoders/ico';
import { encodePcx } from '../src/lib/encoders/pcx';
import { encodePng } from '../src/lib/encoders/png';
import { encodeQoi } from '../src/lib/encoders/qoi';
import { encodeTga } from '../src/lib/encoders/tga';
import type { Frame, SpriteProject } from '../src/lib/spritesheet/types';
import { decodeAseprite } from './decoders/ase';
import { decodeBmp } from './decoders/bmp';
import { decodeFlic } from './decoders/flic';
import { decodePcx } from './decoders/pcx';
import { decodeQoi } from './decoders/qoi';
import { decodeTga } from './decoders/tga';

function project(frame: Frame): SpriteProject {
  return { width: frame.width, height: frame.height, frames: [frame], tags: [] };
}

function gifFrames(frame: Frame) {
  return decompressFrames(parseGIF(encodeGif(project(frame)).data), true);
}

const onePixel: Frame = {
  index: 0,
  width: 1,
  height: 1,
  durationMs: 100,
  data: new Uint8ClampedArray([255, 0, 0, 255]),
};

const clearFrame: Frame = {
  index: 0,
  width: 2,
  height: 2,
  durationMs: 100,
  data: new Uint8ClampedArray(2 * 2 * 4),
};

describe('1x1 frames', () => {
  it('round-trips every lossless encoder', () => {
    expect([...decodeBmp(encodeBmp(onePixel).data).data]).toEqual([...onePixel.data]);
    expect([...decodeTga(encodeTga(onePixel).data).data]).toEqual([...onePixel.data]);
    expect([...decodeQoi(encodeQoi(onePixel).data).data]).toEqual([...onePixel.data]);
    expect([...decodeAseprite(encodeAseprite(project(onePixel)).data).frames[0].pixels]).toEqual([
      ...onePixel.data,
    ]);

    // pngjs and UPNG's own decoder both reject valid 1x1 indexed PNGs, so
    // verify the structure and the pixel directly.
    const pngData = Buffer.from(encodePng(onePixel).data);
    expect(pngData.readUInt32BE(16)).toBe(1); // width
    expect(pngData.readUInt32BE(20)).toBe(1); // height

    const idat = pngData.indexOf(Buffer.from('IDAT'));
    const raw = inflateSync(pngData.subarray(idat + 4, idat + 4 + pngData.readUInt32BE(idat - 4)));
    expect(raw[0]).toBe(0); // filter: none
    const pixelIndex = raw[1] >> 7; // 1-bit pixels are packed MSB first
    const plte = pngData.indexOf(Buffer.from('PLTE'));
    const color = [...pngData.subarray(plte + 4 + pixelIndex * 3, plte + 7 + pixelIndex * 3)];
    expect(color).toEqual([255, 0, 0]);

    const pcx = decodePcx(encodePcx(onePixel).data);
    expect([...pcx.data]).toEqual([...onePixel.data]);

    const flic = decodeFlic(encodeFlic(project(onePixel)).data);
    expect(flic.frames).toHaveLength(1);
    expect(flic.width).toBe(1);
  });

  it('encodes a GIF', () => {
    const frames = gifFrames(onePixel);
    expect(frames).toHaveLength(1);
    expect(frames[0].patch[3]).toBe(255);
  });

  it('encodes a multi-size ICO', () => {
    const ico = encodeIco(onePixel).data;
    const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(7); // seven sizes
  });
});

describe('fully transparent frames', () => {
  it('keeps alpha zero in GIF', () => {
    const frames = gifFrames(clearFrame);
    expect(frames[0].patch[3]).toBe(0);
  });

  it('keeps alpha zero in PNG', () => {
    const png = PNG.sync.read(Buffer.from(encodePng(clearFrame).data));
    expect(png.data[3]).toBe(0);
  });

  it('keeps alpha zero in Aseprite', () => {
    const decoded = decodeAseprite(encodeAseprite(project(clearFrame)).data);
    expect(decoded.frames[0].pixels[3]).toBe(0);
  });

  it('keeps alpha zero in BMP, TGA, and QOI', () => {
    expect(decodeBmp(encodeBmp(clearFrame).data).data[3]).toBe(0);
    expect(decodeTga(encodeTga(clearFrame).data).data[3]).toBe(0);
    expect(decodeQoi(encodeQoi(clearFrame).data).data[3]).toBe(0);
  });

  it('still writes a valid FLIC', () => {
    const decoded = decodeFlic(encodeFlic(project(clearFrame)).data);
    expect(decoded.frames).toHaveLength(1);
    expect(decoded.frames[0][3]).toBe(255); // flattened onto the background
  });
});
