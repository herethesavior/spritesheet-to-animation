import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { readImageSize } from '../src/lib/browser/image-header';

function bytes(length: number): Uint8Array {
  return new Uint8Array(length);
}

function writeAscii(target: Uint8Array, offset: number, value: string): void {
  for (let index = 0; index < value.length; index++) {
    target[offset + index] = value.charCodeAt(index);
  }
}

function u16be(target: Uint8Array, offset: number, value: number): void {
  target[offset] = (value >>> 8) & 255;
  target[offset + 1] = value & 255;
}

function u16le(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
}

function u24le(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
}

function u32le(target: Uint8Array, offset: number, value: number): void {
  target[offset] = value & 255;
  target[offset + 1] = (value >>> 8) & 255;
  target[offset + 2] = (value >>> 16) & 255;
  target[offset + 3] = (value >>> 24) & 255;
}

function webp(chunks: { type: string; data: Uint8Array }[]): Uint8Array {
  const total = 12 + chunks.reduce((sum, chunk) => sum + 8 + chunk.data.length, 0);
  const out = bytes(total);
  writeAscii(out, 0, 'RIFF');
  u32le(out, 4, total - 8);
  writeAscii(out, 8, 'WEBP');
  let offset = 12;
  for (const chunk of chunks) {
    writeAscii(out, offset, chunk.type);
    u32le(out, offset + 4, chunk.data.length);
    out.set(chunk.data, offset + 8);
    offset += 8 + chunk.data.length;
  }
  return out;
}

describe('readImageSize', () => {
  it('reads PNG dimensions', () => {
    const png = new PNG({ width: 40, height: 20 });
    expect(readImageSize(PNG.sync.write(png))).toEqual({ width: 40, height: 20 });
  });

  it('reads GIF dimensions', () => {
    const gif = bytes(13);
    writeAscii(gif, 0, 'GIF89a');
    u16le(gif, 6, 320);
    u16le(gif, 8, 200);
    expect(readImageSize(gif)).toEqual({ width: 320, height: 200 });
  });

  it('reads BMP dimensions, including top-down bitmaps', () => {
    const bmp = bytes(54);
    bmp[0] = 0x42;
    bmp[1] = 0x4d;
    u32le(bmp, 14, 40);
    u32le(bmp, 18, 5);
    u32le(bmp, 22, 0xfffffffc); // -4
    expect(readImageSize(bmp)).toEqual({ width: 5, height: 4 });
  });

  it('reads JPEG dimensions after earlier segments', () => {
    const jpeg = bytes(2 + 2 + 6 + 2 + 17);
    jpeg[0] = 0xff;
    jpeg[1] = 0xd8;
    jpeg[2] = 0xff;
    jpeg[3] = 0xe0;
    u16be(jpeg, 4, 6);
    const sof = 10;
    jpeg[sof] = 0xff;
    jpeg[sof + 1] = 0xc0;
    u16be(jpeg, sof + 2, 17);
    jpeg[sof + 4] = 8; // precision
    u16be(jpeg, sof + 5, 48); // height
    u16be(jpeg, sof + 7, 64); // width
    expect(readImageSize(jpeg)).toEqual({ width: 64, height: 48 });
  });

  it('reads WebP VP8X dimensions', () => {
    const data = bytes(10);
    u24le(data, 4, 127);
    u24le(data, 7, 63);
    expect(readImageSize(webp([{ type: 'VP8X', data }]))).toEqual({ width: 128, height: 64 });
  });

  it('reads WebP lossless dimensions', () => {
    const data = bytes(5);
    data[0] = 0x2f;
    const bits = 99 | (49 << 14);
    u32le(data, 1, bits);
    expect(readImageSize(webp([{ type: 'VP8L', data }]))).toEqual({ width: 100, height: 50 });
  });

  it('returns null for unknown or truncated data', () => {
    expect(readImageSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(readImageSize(bytes(30))).toBeNull();
  });
});
