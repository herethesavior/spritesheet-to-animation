import type { RgbaImage } from './types';

export interface DetectedGrid {
  /** Null when that axis could not be inferred confidently. */
  columns: number | null;
  rows: number | null;
}

/**
 * Infer a regular grid from transparent gutters.
 *
 * A sheet with k frames per axis has k-1 fully transparent bands between
 * them, evenly spaced. Counting those bands and requiring even spacing
 * avoids a confident wrong answer for sheets whose sprites touch or that
 * have an opaque background - those return null and keep the current grid.
 */
export function detectGrid(image: RgbaImage, alphaThreshold = 8): DetectedGrid {
  const hasContent = (x: number, y: number) => {
    const alpha = image.data[(y * image.width + x) * 4 + 3];
    return alpha > alphaThreshold;
  };

  const columnHasContent = (x: number) => {
    for (let y = 0; y < image.height; y++) if (hasContent(x, y)) return true;
    return false;
  };

  const rowHasContent = (y: number) => {
    for (let x = 0; x < image.width; x++) if (hasContent(x, y)) return true;
    return false;
  };

  return {
    columns: detectAxis(image.width, columnHasContent),
    rows: detectAxis(image.height, rowHasContent),
  };
}

function detectAxis(length: number, hasContent: (position: number) => boolean): number | null {
  const first = Array.from({ length }, (_, index) => index).find(hasContent);
  if (first === undefined) return null;
  let last = first;
  for (let index = length - 1; index > first; index--) {
    if (hasContent(index)) {
      last = index;
      break;
    }
  }

  // Transparent bands strictly between the first and last content.
  const gaps: { start: number; end: number }[] = [];
  let start = -1;
  for (let index = first + 1; index < last; index++) {
    if (!hasContent(index) && start === -1) start = index;
    if (hasContent(index) && start !== -1) {
      gaps.push({ start, end: index - 1 });
      start = -1;
    }
  }
  if (start !== -1) gaps.push({ start, end: last - 1 });

  if (gaps.length === 0) return null;

  // Gap centers are one stride apart when the grid is regular.
  const centers = gaps.map((gap) => (gap.start + gap.end) / 2);
  const strides = centers.slice(1).map((center, index) => center - centers[index]);
  if (strides.length > 0) {
    const min = Math.min(...strides);
    const max = Math.max(...strides);
    if (max - min > Math.max(1, min * 0.1)) return null;
  }

  const frames = gaps.length + 1;
  // The first and last frame must be at least as wide as half a stride;
  // otherwise the "gaps" are probably internal detail, not cell borders.
  const firstWidth = gaps[0].start - first + 1;
  const lastWidth = last - gaps[gaps.length - 1].end + 1;
  const stride = strides.length > 0 ? strides[0] : firstWidth;
  if (firstWidth < stride / 2 || lastWidth < stride / 2) return null;

  return frames;
}
