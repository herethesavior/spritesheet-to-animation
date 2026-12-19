import type { FrameOrder, GridSettings } from './types';

export interface GridGeometry {
  columns: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  /** Frame width + horizontal spacing. */
  strideX: number;
  /** Frame height + vertical spacing. */
  strideY: number;
  /** X of the first frame. */
  originX: number;
  /** Y of the first frame. */
  originY: number;
  /** Pixels left over on the right after the last frame. */
  remainderX: number;
  /** Pixels left over at the bottom after the last frame. */
  remainderY: number;
  /** Total cells in the grid (before frame-count limits or skipping). */
  cells: number;
}

export class GridError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GridError';
  }
}

type GridAxes = Pick<GridGeometry, 'columns' | 'rows'>;

/** Cell index for a row/column position, matching sliceSheet's order. */
export function cellIndex(
  row: number,
  col: number,
  columns: number,
  rows: number,
  order: FrameOrder,
): number {
  return order === 'column-major' ? col * rows + row : row * columns + col;
}

/** Row and column for a cell index in the current sequence order. */
export function cellPosition(
  index: number,
  grid: GridAxes,
  order: FrameOrder,
): { row: number; col: number } {
  if (order === 'column-major') {
    return { row: index % grid.rows, col: Math.floor(index / grid.rows) };
  }
  return { row: Math.floor(index / grid.columns), col: index % grid.columns };
}

/**
 * Keep a cell selection attached to the same visual cell when the grid's
 * shape or ordering changes. Returns null when that cell no longer exists.
 */
export function remapCellIndex(
  index: number,
  from: GridAxes,
  fromOrder: FrameOrder,
  to: GridAxes,
  toOrder: FrameOrder,
): number | null {
  const { row, col } = cellPosition(index, from, fromOrder);
  if (row >= to.rows || col >= to.columns) return null;
  return cellIndex(row, col, to.columns, to.rows, toOrder);
}

function requireInt(value: number, name: string, min: number): number {
  if (!Number.isFinite(value) || Math.floor(value) !== value) {
    throw new GridError(`${name} must be a whole number.`);
  }
  if (value < min) {
    throw new GridError(`${name} must be at least ${min}.`);
  }
  return value;
}

/**
 * Work out frame size and placement for a sheet.
 *
 * Leftover pixels are allowed (and reported) so a sheet with a stray border
 * still produces frames; the UI surfaces the remainder as a hint.
 */
export function computeGrid(
  sheetWidth: number,
  sheetHeight: number,
  settings: GridSettings,
): GridGeometry {
  requireInt(sheetWidth, 'Sheet width', 1);
  requireInt(sheetHeight, 'Sheet height', 1);

  const columns = requireInt(settings.columns, 'Columns', 1);
  const rows = requireInt(settings.rows, 'Rows', 1);
  const marginLeft = requireInt(settings.marginLeft, 'Left margin', 0);
  const marginRight = requireInt(settings.marginRight, 'Right margin', 0);
  const marginTop = requireInt(settings.marginTop, 'Top margin', 0);
  const marginBottom = requireInt(settings.marginBottom, 'Bottom margin', 0);
  const spacingX = requireInt(settings.spacingX, 'Horizontal spacing', 0);
  const spacingY = requireInt(settings.spacingY, 'Vertical spacing', 0);

  const usableWidth = sheetWidth - marginLeft - marginRight;
  const usableHeight = sheetHeight - marginTop - marginBottom;

  if (usableWidth <= 0 || usableHeight <= 0) {
    throw new GridError('Margins are larger than the sheet.');
  }

  const widthForFrames = usableWidth - spacingX * (columns - 1);
  const heightForFrames = usableHeight - spacingY * (rows - 1);

  if (widthForFrames < columns || heightForFrames < rows) {
    throw new GridError(
      'That grid does not fit: frames would be smaller than one pixel. Reduce columns, rows, spacing, or margins.',
    );
  }

  const frameWidth = Math.floor(widthForFrames / columns);
  const frameHeight = Math.floor(heightForFrames / rows);

  return {
    columns,
    rows,
    frameWidth,
    frameHeight,
    strideX: frameWidth + spacingX,
    strideY: frameHeight + spacingY,
    originX: marginLeft,
    originY: marginTop,
    remainderX: widthForFrames - frameWidth * columns,
    remainderY: heightForFrames - frameHeight * rows,
    cells: columns * rows,
  };
}
