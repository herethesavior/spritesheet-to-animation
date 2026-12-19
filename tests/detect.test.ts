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

/** A sheet with an outer margin and spacing, like a packed atlas. */
function marginedSheet(
  columns: number,
  rows: number,
  cell: number,
  content: number,
  margin: number,
  spacing: number,
): ReturnType<typeof makeImage> {
  const width = margin * 2 + columns * cell + (columns - 1) * spacing;
  const height = margin * 2 + rows * cell + (rows - 1) * spacing;
  return makeImage(width, height, (x, y) => {
    const localX = x - margin;
    const localY = y - margin;
    if (localX < 0 || localY < 0) return [0, 0, 0, 0];
    const column = Math.floor(localX / (cell + spacing));
    const row = Math.floor(localY / (cell + spacing));
    if (column >= columns || row >= rows) return [0, 0, 0, 0];
    const cellX = localX - column * (cell + spacing);
    const cellY = localY - row * (cell + spacing);
    if (cellX >= cell || cellY >= cell) return [0, 0, 0, 0];
    const pad = Math.floor((cell - content) / 2);
    const inside = cellX >= pad && cellX < pad + content && cellY >= pad && cellY < pad + content;
    return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
  });
}

/** A sheet whose cells hold very different amounts of art, like a character sheet. */
function irregularSheet(columns: number, rows: number, cell: number): ReturnType<typeof makeImage> {
  return makeImage(columns * cell, rows * cell, (x, y) => {
    const column = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    const index = row * columns + column;
    const localX = x - column * cell;
    const localY = y - row * cell;

    if (index === 27) return [0, 0, 0, 0];

    // One cell is two clusters with an internal gap, as in a separated pose.
    if (index === 16) {
      const inside =
        localX >= 8 &&
        localX < cell - 8 &&
        ((localY >= 8 && localY < cell * 0.4) || (localY >= cell * 0.55 && localY < cell - 8));
      return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
    }

    // One cell is a tiny dot.
    if (index === 23) {
      const inside = Math.abs(localX - cell / 2) < 2 && Math.abs(localY - cell / 2) < 2;
      return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
    }

    const inset = 6 + (index % 5) * 2;
    const padX = inset + ((index % 3) - 1) * 2;
    const padY = inset;
    const width = cell - inset * 2;
    const height = cell - inset * 2 - (index % 3) * 2;
    const inside =
      localX >= padX && localX < padX + width && localY >= padY && localY < padY + height;
    return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
  });
}

/** An opaque sheet with a solid background, like a flattened JPEG export. */
function opaqueGrid(
  columns: number,
  rows: number,
  cell: number,
  content: number,
): ReturnType<typeof makeImage> {
  return makeImage(columns * cell, rows * cell, (x, y) => {
    const localX = x % cell;
    const localY = y % cell;
    const pad = Math.floor((cell - content) / 2);
    const inside =
      localX >= pad && localX < pad + content && localY >= pad && localY < pad + content;
    return inside ? [10, 20, 30, 255] : [255, 255, 255, 255];
  });
}

/** Arbitrary cell and content sizes, with an optional gap and background. */
function rectGrid(
  columns: number,
  rows: number,
  cellWidth: number,
  cellHeight: number,
  contentWidth: number,
  contentHeight: number,
  options: { gap?: number; background?: [number, number, number, number] } = {},
): ReturnType<typeof makeImage> {
  const { gap = 0, background = [0, 0, 0, 0] } = options;
  const width = columns * cellWidth + (columns - 1) * gap;
  const height = rows * cellHeight + (rows - 1) * gap;
  return makeImage(width, height, (x, y) => {
    const column = Math.min(columns - 1, Math.floor(x / (cellWidth + gap)));
    const row = Math.min(rows - 1, Math.floor(y / (cellHeight + gap)));
    const localX = x - column * (cellWidth + gap);
    const localY = y - row * (cellHeight + gap);
    const padX = Math.floor((cellWidth - contentWidth) / 2);
    const padY = Math.floor((cellHeight - contentHeight) / 2);
    const inside =
      localX >= padX &&
      localX < padX + contentWidth &&
      localY >= padY &&
      localY < padY + contentHeight;
    return inside ? [255, 0, 0, 255] : background;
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

  it('reports a single sprite as one cell', () => {
    expect(detectGrid(gridSheet(1, 1, 32, 24))).toEqual({ columns: 1, rows: 1 });
  });

  it('rejects uneven gutters', () => {
    const image = makeImage(96, 16, (x, y) => {
      const inBlock = (x >= 2 && x < 12) || (x >= 16 && x < 26) || (x >= 60 && x < 70);
      return inBlock && y >= 2 && y < 14 ? [255, 0, 0, 255] : [0, 0, 0, 0];
    });
    expect(detectGrid(image).columns).toBeNull();
  });

  it('detects a grid with very uneven sprite sizes and an internal gap', () => {
    expect(detectGrid(irregularSheet(5, 6, 64))).toEqual({ columns: 5, rows: 6 });
  });

  it('detects a grid on an opaque background', () => {
    expect(detectGrid(opaqueGrid(4, 2, 32, 24))).toEqual({ columns: 4, rows: 2 });
  });

  it('detects a grid on an opaque color-key background', () => {
    expect(detectGrid(rectGrid(4, 2, 32, 32, 24, 24, { background: [255, 0, 255, 255] }))).toEqual({
      columns: 4,
      rows: 2,
    });
  });

  it('detects non-square cells', () => {
    expect(detectGrid(rectGrid(4, 2, 64, 32, 56, 24))).toEqual({ columns: 4, rows: 2 });
  });

  it('detects one-pixel gutters', () => {
    expect(detectGrid(rectGrid(4, 2, 32, 32, 31, 31, { gap: 1 }))).toEqual({
      columns: 4,
      rows: 2,
    });
  });

  it('ignores drawn grid lines', () => {
    const image = makeImage(4 * 32 + 3, 2 * 32 + 1, (x, y) => {
      if (x % 33 === 32 || y % 33 === 32) return [0, 0, 0, 255];
      const localX = x % 33;
      const localY = y % 33;
      return localX >= 4 && localX < 28 && localY >= 4 && localY < 28
        ? [255, 0, 0, 255]
        : [0, 0, 0, 0];
    });
    expect(detectGrid(image)).toEqual({ columns: 4, rows: 2 });
  });

  it('detects a grid with an outer margin and spacing', () => {
    expect(detectGrid(marginedSheet(4, 2, 32, 28, 4, 2))).toEqual({ columns: 4, rows: 2 });
  });

  it('detects a vertical strip', () => {
    expect(detectGrid(gridSheet(1, 8, 32, 24))).toEqual({ columns: 1, rows: 8 });
  });

  it('detects a horizontal strip', () => {
    expect(detectGrid(gridSheet(8, 1, 16, 12))).toEqual({ columns: 8, rows: 1 });
  });

  it('detects a strip whose last cell is empty', () => {
    const image = makeImage(5 * 32, 32, (x, y) => {
      const column = Math.floor(x / 32);
      if (column === 4) return [0, 0, 0, 0];
      const localX = x % 32;
      const localY = y % 32;
      const inside = localX >= 8 && localX < 24 && localY >= 4 && localY < 28;
      return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
    });
    expect(detectGrid(image)).toEqual({ columns: 5, rows: 1 });
  });

  it('tolerates an empty cell', () => {
    const image = makeImage(4 * 32, 2 * 32, (x, y) => {
      const column = Math.floor(x / 32);
      const row = Math.floor(y / 32);
      if (row * 4 + column === 3) return [0, 0, 0, 0];
      const localX = x % 32;
      const localY = y % 32;
      const inside = localX >= 8 && localX < 24 && localY >= 8 && localY < 24;
      return inside ? [255, 0, 0, 255] : [0, 0, 0, 0];
    });
    expect(detectGrid(image)).toEqual({ columns: 4, rows: 2 });
  });

  it('ignores RGB values in fully transparent pixels', () => {
    const image = gridSheet(4, 2, 32, 24);
    for (let i = 0; i < image.data.length; i += 4) {
      if (image.data[i + 3] === 0) {
        image.data[i] = 255;
        image.data[i + 1] = 255;
        image.data[i + 2] = 255;
      }
    }
    expect(detectGrid(image)).toEqual({ columns: 4, rows: 2 });
  });

  it('detects the smallest supported cells', () => {
    expect(detectGrid(gridSheet(4, 2, 8, 6))).toEqual({ columns: 4, rows: 2 });
  });

  it('detects a long dense strip', () => {
    expect(detectGrid(gridSheet(300, 1, 8, 6))).toEqual({ columns: 300, rows: 1 });
  });

  it('gives up on a fully transparent sheet', () => {
    expect(detectGrid(makeImage(32, 32, () => [0, 0, 0, 0]))).toEqual({
      columns: null,
      rows: null,
    });
  });
});
