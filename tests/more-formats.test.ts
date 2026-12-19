import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { encodeIco } from '../src/lib/encoders/ico';
import { encodePcx } from '../src/lib/encoders/pcx';
import { encodePixlyFiles } from '../src/lib/encoders/pixly';
import type { Frame, SpriteProject } from '../src/lib/spritesheet/types';
import { decodePcx } from './decoders/pcx';
import { makeImage, solidFrame } from './helpers';

function decodeIco(input: Uint8Array) {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (view.getUint16(0, true) !== 0 || view.getUint16(2, true) !== 1) {
    throw new Error('Bad ICO header');
  }
  const count = view.getUint16(4, true);
  const entries = [];
  for (let index = 0; index < count; index++) {
    const offset = 6 + index * 16;
    const width = input[offset] === 0 ? 256 : input[offset];
    const height = input[offset + 1] === 0 ? 256 : input[offset + 1];
    const bytes = view.getUint32(offset + 8, true);
    const dataOffset = view.getUint32(offset + 12, true);
    const png = PNG.sync.read(Buffer.from(input.subarray(dataOffset, dataOffset + bytes)));
    entries.push({ width, height, png });
  }
  return entries;
}

describe('ICO', () => {
  it('writes a directory of decodable PNG images at each size', () => {
    const file = encodeIco(solidFrame(0, [255, 0, 0, 255], 8), { sizes: [16, 32, 48] });
    const entries = decodeIco(file.data);

    expect(entries.map((entry) => entry.width)).toEqual([16, 32, 48]);
    for (const entry of entries) {
      expect(entry.png.width).toBe(entry.width);
      expect(entry.png.height).toBe(entry.height);
      expect([...entry.png.data.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
    }
  });

  it('centers a non-square frame without stretching it', () => {
    const image = makeImage(4, 2, () => [255, 0, 0, 255]);
    const frame: Frame = {
      index: 0,
      width: 4,
      height: 2,
      data: image.data,
      durationMs: 100,
    };

    const [entry] = decodeIco(encodeIco(frame, { sizes: [8] }).data);
    expect(entry.png.width).toBe(8);
    expect(entry.png.height).toBe(8);
    // 4x2 becomes 8x4, centered vertically: rows 2-5 are art, the rest transparent.
    const alphaAt = (x: number, y: number) => entry.png.data[(y * 8 + x) * 4 + 3];
    expect(alphaAt(4, 0)).toBe(0);
    expect(alphaAt(4, 2)).toBe(255);
    expect(alphaAt(4, 5)).toBe(255);
    expect(alphaAt(4, 6)).toBe(0);
  });
});

describe('PCX', () => {
  it('round-trips a small pixel-art frame exactly', () => {
    const frame: Frame = {
      index: 0,
      width: 5,
      height: 3,
      durationMs: 100,
      data: makeImage(5, 3, (x, y) => {
        if (y === 0) return [255, 0, 0, 255];
        if (y === 1) return [0, 128, 255, 255];
        return [x * 40, 255, 0, 255];
      }).data,
    };

    const decoded = decodePcx(encodePcx(frame).data);
    expect(decoded.width).toBe(5);
    expect(decoded.height).toBe(3);
    expect(decoded.palette).toHaveLength(256);
    expect([...decoded.data]).toEqual([...frame.data]);
  });
});

describe('Pixly .anim', () => {
  it('writes the XML manifest plus a companion PNG sheet', () => {
    const project: SpriteProject = {
      width: 4,
      height: 4,
      frames: [solidFrame(0, [255, 0, 0, 255], 4), solidFrame(1, [0, 255, 0, 255], 4)],
      tags: [],
    };

    const zip = encodePixlyFiles(project);
    const entries = unzipSync(zip.data);
    expect(Object.keys(entries).sort()).toEqual(['animation.anim', 'animation.png']);

    const xml = new TextDecoder().decode(entries['animation.anim']);
    expect(xml).toContain('<PixlyAnimation version="1.5">');
    expect(xml).toContain('totalCollumns="2"');
    expect(xml).toContain('collumn="1"');
    expect([...xml.matchAll(/<Frame /g)]).toHaveLength(2);

    const sheet = PNG.sync.read(Buffer.from(entries['animation.png']));
    expect(sheet.width).toBe(8);
    expect(sheet.height).toBe(8);
    // Frame 0 lives in the top XML row, which is the bottom PNG row.
    const pixel = (x: number, y: number) => {
      const offset = (y * sheet.width + x) * 4;
      return [...sheet.data.subarray(offset, offset + 4)];
    };
    expect(pixel(0, 4)).toEqual([255, 0, 0, 255]);
    expect(pixel(4, 4)).toEqual([0, 255, 0, 255]);
  });
});
