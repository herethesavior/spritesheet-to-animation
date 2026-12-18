import type { AnimationTag } from './types';

export interface RowTagOptions {
  /** Comma-separated tag names, one per row. */
  names: string;
  columns: number;
  rows: number;
  /** Number of frames that will actually be exported. */
  frameCount: number;
  /** Tags need contiguous row-major frames with nothing excluded. */
  eligible: boolean;
}

/**
 * Turn row names ("idle, walk, jump") into Aseprite animation tags.
 * Missing names fall back to row_1, row_2, ...
 */
export function buildRowTags({
  names,
  columns,
  rows,
  frameCount,
  eligible,
}: RowTagOptions): AnimationTag[] {
  if (!eligible || names.trim() === '' || frameCount === 0) return [];

  const parsed = names.split(',').map((name) => name.trim());
  const tags: AnimationTag[] = [];

  for (let row = 0; row < rows; row++) {
    const from = row * columns;
    const to = Math.min(from + columns - 1, frameCount - 1);
    if (from > to) break;
    tags.push({
      name: parsed[row] || `row_${row + 1}`,
      from,
      to,
      direction: 'forward',
    });
  }

  return tags;
}
