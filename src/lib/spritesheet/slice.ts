import { computeGrid, type GridGeometry } from './grid';
import type { Frame, GridSettings, RgbaImage } from './types';

export interface SliceResult {
  frames: Frame[];
  geometry: GridGeometry;
  /** Cells dropped because they were fully transparent. */
  emptySkipped: number;
  /** Cells dropped by the frame-count limit. */
  truncated: number;
}

/** Extract a rectangle from an RGBA image into a new buffer. */
export function extractRegion(
  sheet: RgbaImage,
  left: number,
  top: number,
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcStart = ((top + y) * sheet.width + left) * 4;
    out.set(sheet.data.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
  }
  return out;
}

/** True when every pixel has alpha 0. */
export function isEmptyFrame(data: Uint8ClampedArray): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) return false;
  }
  return true;
}

function cellAt(
  index: number,
  geometry: GridGeometry,
  order: GridSettings['order'],
): { row: number; col: number } {
  if (order === 'column-major') {
    return { row: index % geometry.rows, col: Math.floor(index / geometry.rows) };
  }
  return { row: Math.floor(index / geometry.columns), col: index % geometry.columns };
}

/**
 * Cut a sheet into frames, row-major (left to right, then next row) by
 * default. Frame indices are renumbered after skipping.
 */
export function sliceSheet(
  sheet: RgbaImage,
  settings: GridSettings,
  durationMs = 100,
): SliceResult {
  const geometry = computeGrid(sheet.width, sheet.height, settings);
  const requested =
    settings.frameCount === null
      ? geometry.cells
      : Math.min(geometry.cells, Math.max(0, Math.floor(settings.frameCount)));

  const frames: Frame[] = [];
  let emptySkipped = 0;

  for (let cell = 0; cell < requested; cell++) {
    const { row, col } = cellAt(cell, geometry, settings.order);
    const left = geometry.originX + col * geometry.strideX;
    const top = geometry.originY + row * geometry.strideY;
    const data = extractRegion(sheet, left, top, geometry.frameWidth, geometry.frameHeight);

    if (settings.skipEmpty && isEmptyFrame(data)) {
      emptySkipped++;
      continue;
    }

    frames.push({
      index: frames.length,
      width: geometry.frameWidth,
      height: geometry.frameHeight,
      data,
      durationMs,
    });
  }

  return {
    frames,
    geometry,
    emptySkipped,
    truncated: geometry.cells - requested,
  };
}
