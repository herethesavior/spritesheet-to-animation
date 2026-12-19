import { describe, expect, it } from 'vitest';
import { detectGrid } from '../src/lib/spritesheet/detect';
import { makeImage, solidImage } from './helpers';

/** A sheet of `columns` x `rows` cells, each with a centered solid block. */
function gridSheet(
  columns: number,
  rows: number,
  cell: number,
  content: number,
  gap = 0,
): ReturnType<typeof makeImage> {
  const width = columns * cell + (columns - 1) * gap;
  const height = rows * cell + (rows - 1) * gap;
  return makeImage(width, height, (x, y) => {
    const column = Math.min(columns - 1, Math.floor(x / (cell + gap)));
    const row = Math.min(rows - 1, Math.floor(y / (cell + gap)));
    const localX = x - column * (cell + gap);
    const localY = y - row * (cell + gap);
    const pad = Math.floor((cell - content) / 2);
    const inside =
      localX >= pad && localX < pad + content && localY >= pad && localY < pad + content;
    return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
  });
}

describe('detectGrid', () => {
  it('detects a plain 4x2 grid', () => {
    expect(detectGrid(gridSheet(4, 2, 32, 24))).toEqual({ columns: 4, rows: 2 });
  });

  it('detects a 5x5 grid', () => {
    expect(detectGrid(gridSheet(5, 5, 64, 48))).toEqual({ columns: 5, rows: 5 });
  });

  it('detects cells separated by spacing', () => {
    expect(detectGrid(gridSheet(4, 2, 32, 24, 4))).toEqual({ columns: 4, rows: 2 });
  });

  it('gives up when sprites touch, instead of guessing', () => {
    expect(detectGrid(gridSheet(4, 2, 32, 32))).toEqual({ columns: null, rows: null });
  });

  it('gives up on an opaque sheet', () => {
    expect(detectGrid(solidImage(64, 64, [10, 20, 30, 255]))).toEqual({
      columns: null,
      rows: null,
    });
  });

  it('gives up on a single frame', () => {
    expect(detectGrid(gridSheet(1, 1, 32, 24))).toEqual({ columns: null, rows: null });
  });

  it('rejects uneven gutters', () => {
    const image = makeImage(96, 16, (x, y) => {
      const inBlock = (x >= 2 && x < 12) || (x >= 16 && x < 26) || (x >= 60 && x < 70);
      return inBlock && y >= 2 && y < 14 ? [255, 0, 0, 255] : [0, 0, 0, 0];
    });
    expect(detectGrid(image).columns).toBeNull();
  });
});
