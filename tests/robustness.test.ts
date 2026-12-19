import { decompressFrames, parseGIF } from 'gifuct-js';
import { describe, expect, it } from 'vitest';
import { MAX_SHEET_DIMENSION, MAX_SHEET_PIXELS, validateSheetSize } from '../src/lib/browser/image';
import { encodeAseprite } from '../src/lib/encoders/aseprite';
import { encodeFlic } from '../src/lib/encoders/flic';
import { encodeGif } from '../src/lib/encoders/gif';
import { encodePcx } from '../src/lib/encoders/pcx';
import { encodeTga } from '../src/lib/encoders/tga';
import { zipFiles } from '../src/lib/encoders/zip';
import { prepareProject } from '../src/lib/spritesheet/project';
import type { Frame, SpriteProject } from '../src/lib/spritesheet/types';
import { solidFrame } from './helpers';

function project(frames: Frame[]): SpriteProject {
  return { width: 2, height: 2, frames, tags: [] };
}

function decodeGif(data: Uint8Array) {
  return decompressFrames(parseGIF(data), true);
}

describe('GIF transparency', () => {
  it('keeps semi-transparent pixels transparent', () => {
    const file = encodeGif(
      project([solidFrame(0, [255, 0, 0, 255]), solidFrame(1, [255, 0, 0, 100])]),
    );
    const frames = decodeGif(file.data);

    expect(frames).toHaveLength(2);
    expect(frames[0].patch[3]).toBe(255);
    expect(frames[1].patch[3]).toBe(0);
  });

  it('stays opaque when nothing is transparent', () => {
    const frames = decodeGif(encodeGif(project([solidFrame(0, [12, 200, 90, 255])])).data);
    expect(frames[0].patch[3]).toBe(255);
  });
});

describe('ZIP safety', () => {
  it('refuses duplicate entry names instead of silently overwriting', () => {
    expect(() =>
      zipFiles([
        { name: 'frame.png', mimeType: 'image/png', data: new Uint8Array([1]) },
        { name: 'frame.png', mimeType: 'image/png', data: new Uint8Array([2]) },
      ]),
    ).toThrow(/Duplicate file name/);
  });
});

describe('sheet size limits', () => {
  it('accepts ordinary sheets', () => {
    expect(() => validateSheetSize(128, 64)).not.toThrow();
    expect(() => validateSheetSize(4000, 4000)).not.toThrow();
  });

  it('rejects empty dimensions', () => {
    expect(() => validateSheetSize(0, 10)).toThrow(/no pixels/);
  });

  it('rejects oversized sides', () => {
    expect(() => validateSheetSize(MAX_SHEET_DIMENSION + 1, 10)).toThrow(/limit/);
  });

  it('rejects too many pixels', () => {
    const height = Math.floor(MAX_SHEET_PIXELS / 4000) + 1;
    expect(() => validateSheetSize(4000, height)).toThrow(/megapixels/);
  });
});

describe('prepareProject', () => {
  it('scales frames and updates the project canvas size', () => {
    const source: SpriteProject = {
      ...project([solidFrame(0, [1, 2, 3, 255]), solidFrame(1, [4, 5, 6, 128])]),
      tags: [{ name: 'walk', from: 0, to: 1, direction: 'forward' }],
    };

    const scaled = prepareProject(source, 3);
    expect(scaled.width).toBe(6);
    expect(scaled.height).toBe(6);
    expect(scaled.frames.every((frame) => frame.width === 6 && frame.height === 6)).toBe(true);
    expect(scaled.tags).toEqual(source.tags);
  });

  it('renumbers frames after scaling', () => {
    const frames = [
      { ...solidFrame(5, [1, 2, 3, 255]), index: 5 },
      { ...solidFrame(9, [4, 5, 6, 255]), index: 9 },
    ];
    const prepared = prepareProject(project(frames), 2);
    expect(prepared.frames.map((frame) => frame.index)).toEqual([0, 1]);
  });

  it('rejects an empty project', () => {
    expect(() => prepareProject(project([]), 2)).toThrow(/No frames/);
  });

  it('rejects mismatched frame sizes before an encoder sees them', () => {
    expect(() =>
      prepareProject(
        {
          width: 2,
          height: 2,
          frames: [solidFrame(0, [1, 2, 3, 255]), solidFrame(1, [1, 2, 3, 255], 1)],
          tags: [],
        },
        1,
      ),
    ).toThrow(/same size/);
  });

  it('refuses a scaled export that would exhaust memory', () => {
    // Dimensions alone are enough: the guard must run before any pixel buffer
    // is allocated, so the placeholder data is never read.
    const big: Frame = {
      index: 0,
      width: 4000,
      height: 4000,
      durationMs: 100,
      data: new Uint8ClampedArray(0),
    };
    expect(() =>
      prepareProject({ width: 4000, height: 4000, frames: [big, big, big], tags: [] }, 2),
    ).toThrow(/32 megapixels/);
  });

  it('rejects a non-positive scale', () => {
    expect(() => prepareProject(project([solidFrame(0, [1, 2, 3, 255])]), 0)).toThrow(/at least 1/);
  });
});

describe('format dimension limits', () => {
  const tooWide: Frame = {
    index: 0,
    width: 70_000,
    height: 1,
    durationMs: 100,
    data: new Uint8ClampedArray(0),
  };

  it('GIF refuses a side that does not fit its 16-bit fields', () => {
    expect(() => encodeGif({ width: 70_000, height: 1, frames: [tooWide], tags: [] })).toThrow(
      /65535/,
    );
  });

  it('TGA refuses a side that does not fit its 16-bit fields', () => {
    expect(() => encodeTga(tooWide)).toThrow(/65535/);
  });

  it('PCX refuses a width whose padded scanline does not fit', () => {
    expect(() => encodePcx(tooWide)).toThrow(/65534/);
    expect(() => encodePcx({ ...tooWide, width: 65_535 })).toThrow(/65534/);
  });
});

describe('frame-count limits', () => {
  const frame = solidFrame(0, [1, 2, 3, 255]);
  const tooMany = Array.from({ length: 0x10000 }, () => frame);

  it('Aseprite refuses more frames than a u16 can store', () => {
    expect(() => encodeAseprite({ ...project(tooMany) })).toThrow(/65535/);
  });

  it('FLIC refuses more frames than a u16 can store', () => {
    expect(() => encodeFlic({ ...project(tooMany) })).toThrow(/65535/);
  });
});
