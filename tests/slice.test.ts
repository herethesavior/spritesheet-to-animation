import { describe, expect, it } from 'vitest';
import { sliceSheet } from '../src/lib/spritesheet/slice';
import { DEFAULT_GRID } from '../src/lib/spritesheet/types';
import { makeImage, pixelAt } from './helpers';

const RED = [255, 0, 0, 255] as const;
const GREEN = [0, 255, 0, 255] as const;
const BLUE = [0, 0, 255, 255] as const;
const CLEAR = [0, 0, 0, 0] as const;

/** 2x2 cells of 4x4 pixels, each cell a solid color. */
function fourColorSheet() {
  return makeImage(8, 8, (x, y) => {
    const cellX = x < 4 ? 0 : 1;
    const cellY = y < 4 ? 0 : 1;
    if (cellX === 0 && cellY === 0) return [...RED];
    if (cellX === 1 && cellY === 0) return [...GREEN];
    if (cellX === 0 && cellY === 1) return [...BLUE];
    return [255, 255, 0, 255];
  });
}

const grid = { ...DEFAULT_GRID, columns: 2, rows: 2 };

describe('sliceSheet', () => {
  it('cuts row-major by default', () => {
    const result = sliceSheet(fourColorSheet(), grid, 50);

    expect(result.frames).toHaveLength(4);
    expect(result.frames[0].durationMs).toBe(50);
    expect(pixelAt(result.frames[0].data, 4, 0, 0)).toEqual([...RED]);
    expect(pixelAt(result.frames[1].data, 4, 0, 0)).toEqual([...GREEN]);
    expect(pixelAt(result.frames[2].data, 4, 0, 0)).toEqual([...BLUE]);
  });

  it('supports column-major order', () => {
    const result = sliceSheet(fourColorSheet(), { ...grid, order: 'column-major' });
    expect(pixelAt(result.frames[1].data, 4, 0, 0)).toEqual([...BLUE]);
  });

  it('respects margins and spacing', () => {
    const sheet = makeImage(10, 10, (x, y) =>
      x >= 1 && x < 5 && y >= 1 && y < 5 ? [...RED] : [...CLEAR],
    );
    const result = sliceSheet(sheet, {
      ...grid,
      columns: 1,
      rows: 1,
      marginLeft: 1,
      marginTop: 1,
      marginRight: 4,
      marginBottom: 4,
    });

    expect(result.geometry.frameWidth).toBe(5);
    expect(result.geometry.frameHeight).toBe(5);
    expect(pixelAt(result.frames[0].data, 5, 0, 0)).toEqual([...RED]);
  });

  it('places cells correctly with both margins and spacing', () => {
    const sheet = makeImage(11, 5, (x) => {
      if (x >= 1 && x < 5) return [...RED];
      if (x >= 6 && x < 10) return [...GREEN];
      return [...CLEAR];
    });
    const result = sliceSheet(sheet, {
      ...grid,
      columns: 2,
      rows: 1,
      marginLeft: 1,
      marginRight: 1,
      spacingX: 1,
    });

    expect(result.geometry.frameWidth).toBe(4);
    expect(result.geometry.strideX).toBe(5);
    expect(pixelAt(result.frames[0].data, 4, 0, 0)).toEqual([...RED]);
    expect(pixelAt(result.frames[1].data, 4, 0, 0)).toEqual([...GREEN]);
  });

  it('skips fully transparent cells when asked', () => {
    const sheet = makeImage(8, 4, (x) => (x < 4 ? [...RED] : [...CLEAR]));
    const withoutSkip = sliceSheet(sheet, { ...grid, columns: 2, rows: 1 });
    const withSkip = sliceSheet(sheet, {
      ...grid,
      columns: 2,
      rows: 1,
      skipEmpty: true,
    });

    expect(withoutSkip.frames).toHaveLength(2);
    expect(withSkip.frames).toHaveLength(1);
    expect(withSkip.emptySkipped).toBe(1);
    expect(withSkip.frames[0].index).toBe(0);
  });

  it('limits the frame count and reports truncation', () => {
    const result = sliceSheet(fourColorSheet(), { ...grid, frameCount: 2 });
    expect(result.frames).toHaveLength(2);
    expect(result.truncated).toBe(2);
  });
});
