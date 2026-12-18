import { describe, expect, it } from 'vitest';
import { computeGrid, GridError } from '../src/lib/spritesheet/grid';
import { DEFAULT_GRID } from '../src/lib/spritesheet/types';

describe('computeGrid', () => {
  it('computes frame size for a simple 4x2 sheet', () => {
    const geometry = computeGrid(128, 64, {
      ...DEFAULT_GRID,
      columns: 4,
      rows: 2,
    });

    expect(geometry.frameWidth).toBe(32);
    expect(geometry.frameHeight).toBe(32);
    expect(geometry.cells).toBe(8);
    expect(geometry.remainderX).toBe(0);
    expect(geometry.remainderY).toBe(0);
  });

  it('accounts for margins and spacing', () => {
    const geometry = computeGrid(138, 70, {
      ...DEFAULT_GRID,
      columns: 4,
      rows: 2,
      marginLeft: 2,
      marginRight: 2,
      marginTop: 2,
      marginBottom: 2,
      spacingX: 2,
      spacingY: 2,
    });

    expect(geometry.originX).toBe(2);
    expect(geometry.originY).toBe(2);
    expect(geometry.frameWidth).toBe(32);
    expect(geometry.frameHeight).toBe(32);
    expect(geometry.strideX).toBe(34);
    expect(geometry.strideY).toBe(34);
  });

  it('reports leftover pixels instead of silently losing them', () => {
    const geometry = computeGrid(130, 64, {
      ...DEFAULT_GRID,
      columns: 4,
      rows: 2,
    });

    expect(geometry.frameWidth).toBe(32);
    expect(geometry.remainderX).toBe(2);
  });

  it('rejects a grid that cannot fit', () => {
    expect(() => computeGrid(10, 10, { ...DEFAULT_GRID, columns: 20, rows: 1 })).toThrow(GridError);
  });

  it('rejects fractional input', () => {
    expect(() => computeGrid(100, 100, { ...DEFAULT_GRID, columns: 2.5 })).toThrow(GridError);
  });
});
