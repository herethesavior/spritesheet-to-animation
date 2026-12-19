import { describe, expect, it } from 'vitest';
import { computeGrid, GridError, remapCellIndex } from '../src/lib/spritesheet/grid';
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

describe('remapCellIndex', () => {
  const grid = { columns: 4, rows: 2 };

  it('keeps the same visual cell when the order flips', () => {
    // Row 0, column 1 is index 1 row-major and index 2 column-major.
    expect(remapCellIndex(1, grid, 'row-major', grid, 'column-major')).toBe(2);
    expect(remapCellIndex(2, grid, 'column-major', grid, 'row-major')).toBe(1);
  });

  it('keeps the same visual cell when the column count changes', () => {
    expect(remapCellIndex(5, grid, 'row-major', { columns: 2, rows: 4 }, 'row-major')).toBe(3);
  });

  it('drops cells that the new grid no longer has', () => {
    expect(remapCellIndex(7, grid, 'row-major', { columns: 2, rows: 2 }, 'row-major')).toBeNull();
  });
});
