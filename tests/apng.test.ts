import { crc32, inflateSync } from 'node:zlib';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { encodeApng } from '../src/lib/encoders/apng';
import type { SpriteProject } from '../src/lib/spritesheet/types';
import { parseApng } from './decoders/apng';
import { solidFrame } from './helpers';

function project(frames = 3): SpriteProject {
  const colors = [
    [255, 0, 0, 255],
    [0, 255, 0, 255],
    [0, 0, 255, 255],
  ] as const;
  return {
    width: 2,
    height: 2,
    frames: Array.from({ length: frames }, (_, index) =>
      solidFrame(
        index,
        [...colors[index % colors.length]] as [number, number, number, number],
        2,
        (index + 1) * 100,
      ),
    ),
    tags: [],
  };
}

function acTL(bytes: Uint8Array) {
  const parsed = parseApng(bytes);
  const chunk = parsed.chunks.find((entry) => entry.type === 'acTL');
  if (!chunk) throw new Error('missing acTL');
  return chunk;
}

/** Inflate one frame's image data and report the shared IHDR color type. */
function frameData(bytes: Uint8Array, index: number) {
  const parsed = parseApng(bytes);
  const ihdr = parsed.chunks.find((entry) => entry.type === 'IHDR');
  if (!ihdr) throw new Error('missing IHDR');

  const payload =
    index === 0
      ? parsed.chunks.filter((entry) => entry.type === 'IDAT').map((entry) => entry.data)
      : [parsed.chunks.filter((entry) => entry.type === 'fdAT')[index - 1].data.subarray(4)];

  return {
    colorType: ihdr.data[9],
    raw: new Uint8Array(inflateSync(Buffer.concat(payload.map((part) => Buffer.from(part))))),
  };
}

describe('encodeApng', () => {
  it('writes a valid APNG container with one fcTL per frame', () => {
    const file = encodeApng(project());
    const parsed = parseApng(file.data);

    expect(file.name).toBe('animation.png');
    expect(file.mimeType).toBe('image/png');
    expect(parsed.width).toBe(2);
    expect(parsed.height).toBe(2);
    expect(parsed.animation).toEqual({ frameCount: 3, playCount: 0 });
    expect(parsed.frameControls).toHaveLength(3);
    for (const control of parsed.frameControls) {
      expect(control.width).toBe(2);
      expect(control.height).toBe(2);
    }
    expect(parsed.frameControls.map((control) => control.delayNumerator)).toEqual([100, 200, 300]);
    expect(parsed.frameControls.map((control) => control.delayDenominator)).toEqual([
      1000, 1000, 1000,
    ]);
    expect(parsed.sequence).toEqual([0, 1, 2, 3, 4]);
  });

  it('keeps the acTL CRC valid when looping is turned off', () => {
    const file = encodeApng(project(), { loop: false });
    const chunk = acTL(file.data);
    const expected = crc32(Buffer.concat([Buffer.from('acTL'), Buffer.from(chunk.data)]));

    expect(parseApng(file.data).animation).toEqual({ frameCount: 3, playCount: 1 });
    expect(chunk.crc).toBe(expected >>> 0);
  });

  it('keeps the default image readable as a normal PNG', () => {
    const decoded = PNG.sync.read(Buffer.from(encodeApng(project()).data));
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect([...decoded.data.subarray(0, 4)]).toEqual([255, 0, 0, 255]);
  });

  it('stays a plain PNG for a single frame', () => {
    const parsed = parseApng(encodeApng(project(1)).data);
    expect(parsed.animation).toBeNull();
    expect(parsed.frameControls).toHaveLength(0);
  });

  it('rejects a frame that does not match the canvas', () => {
    expect(() =>
      encodeApng({ width: 2, height: 2, frames: [solidFrame(0, [1, 2, 3, 255], 1)], tags: [] }),
    ).toThrow(/same size/);
  });

  it('keeps every frame in the IHDR color type when alpha varies', () => {
    const opaque = solidFrame(0, [255, 0, 0, 255]);
    const translucent = solidFrame(1, [0, 255, 0, 128]);

    for (const frames of [
      [opaque, translucent],
      [translucent, opaque],
    ]) {
      const file = encodeApng({ width: 2, height: 2, frames, tags: [] });
      for (const index of [0, 1]) {
        const decoded = frameData(file.data, index);
        expect(decoded.colorType).toBe(6); // RGBA
        // Two rows, each with a filter byte and two RGBA pixels.
        expect(decoded.raw).toHaveLength(2 * (1 + 2 * 4));
        expect(decoded.raw[0]).toBe(0);
        expect(decoded.raw[1 + 8]).toBe(0);
        expect(decoded.raw[4]).toBe(frames[index].data[3]);
      }
    }
  });
});
