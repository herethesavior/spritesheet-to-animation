import { unzipSync } from 'fflate';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { encodePng, encodePngFrames } from '../src/lib/encoders/png';
import { zipFiles } from '../src/lib/encoders/zip';
import { makeImage, solidFrame } from './helpers';

describe('encodePng', () => {
  it('round-trips pixels through a real PNG decoder', () => {
    const frame = solidFrame(0, [12, 34, 56, 200], 3);
    const file = encodePng(frame);
    const decoded = PNG.sync.read(Buffer.from(file.data));

    expect(decoded.width).toBe(3);
    expect(decoded.height).toBe(3);
    expect([...decoded.data.subarray(0, 4)]).toEqual([12, 34, 56, 200]);
  });

  it('does not truncate incompressible frames', () => {
    // Noisy art is the worst case for UPNG's fixed output buffer.
    let seed = 12345;
    const image = makeImage(32, 32, () => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      const value = seed >>> 24;
      return [value, (value * 7) & 255, (value * 13) & 255, 255];
    });
    const frame = { index: 0, width: 32, height: 32, data: image.data, durationMs: 100 };

    const decoded = PNG.sync.read(Buffer.from(encodePng(frame).data));
    expect(decoded.width).toBe(32);
    expect(decoded.height).toBe(32);
    expect([...decoded.data]).toEqual([...frame.data]);
  });

  it('names frames in sequence', () => {
    const files = encodePngFrames([solidFrame(0, [1, 2, 3, 255]), solidFrame(1, [1, 2, 3, 255])]);
    expect(files.map((file) => file.name)).toEqual(['frame_000.png', 'frame_001.png']);
  });
});

describe('zipFiles', () => {
  it('packs frames and text files into a readable ZIP', () => {
    const frames = encodePngFrames([solidFrame(0, [1, 2, 3, 255])]);
    const zip = zipFiles(frames, {
      name: 'frames.zip',
      textFiles: { 'frames.json': '[{"index":0}]' },
    });

    const entries = unzipSync(zip.data);
    expect(Object.keys(entries).sort()).toEqual(['frame_000.png', 'frames.json']);
    expect(new TextDecoder().decode(entries['frames.json'])).toBe('[{"index":0}]');
  });
});
