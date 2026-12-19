import type { RgbaImage } from './types';

export interface DetectedGrid {
  /** Null when that axis could not be inferred confidently. */
  columns: number | null;
  rows: number | null;
}

/** Below this alpha a pixel is treated as empty. */
const DEFAULT_ALPHA_THRESHOLD = 8;
/** Smallest plausible frame side, in pixels. */
const MIN_CELL = 8;
/** Upper bound on cells per axis; also bounds the candidate search. */
const MAX_CELLS = 512;
/** Per-channel tolerance when matching an opaque background color. */
const BACKGROUND_TOLERANCE = 16;
/** A gutter may sit this far from the ideal cut, as a fraction of the stride. */
const BOUNDARY_TOLERANCE = 0.05;
/** Content-run centers must land this close to a multiple of the stride. */
const PITCH_TOLERANCE = 0.15;
/** Minimum fraction of cells that must contain content. */
const MIN_COVERAGE = 0.6;
/** Minimum share of cell boundaries that must fall on an empty gutter. */
const MIN_BOUNDARY_SCORE = 0.8;
/** Score of a lone content cluster that reads as a single cell on an axis. */
const SINGLE_CELL_SCORE = 0.6;

interface AxisCandidate {
  cells: number;
  stride: number;
  score: number;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/**
 * Infer the regular grid a sheet is laid out on.
 *
 * The sheet is reduced to column and row projection profiles: how many
 * opaque pixels each column or row holds. Every plausible cell count is then
 * scored on three signals:
 *
 * - cell boundaries should fall on empty gutters (with a small tolerance for
 *   sprites that are not perfectly centered),
 * - the spacing between content clusters should repeat at the cell pitch,
 * - cells should actually contain content.
 *
 * This is the same projection-and-periodicity approach used by dedicated
 * spritesheet detectors, and it handles uneven gaps, empty cells, and sheets
 * whose sprites have very different sizes. It stays deterministic and linear
 * enough to run on a full-size sheet.
 */
export function detectGrid(
  image: RgbaImage,
  alphaThreshold = DEFAULT_ALPHA_THRESHOLD,
): DetectedGrid {
  const background = findOpaqueBackground(image, alphaThreshold);
  const columns = new Uint32Array(image.width);
  const rows = new Uint32Array(image.height);

  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const index = (y * image.width + x) * 4;
      if (image.data[index + 3] <= alphaThreshold) continue;
      if (
        background &&
        Math.abs(image.data[index] - background.r) <= BACKGROUND_TOLERANCE &&
        Math.abs(image.data[index + 1] - background.g) <= BACKGROUND_TOLERANCE &&
        Math.abs(image.data[index + 2] - background.b) <= BACKGROUND_TOLERANCE
      ) {
        continue;
      }
      columns[x]++;
      rows[y]++;
    }
  }

  // A drawn border or grid line spans the whole sheet and would otherwise
  // read as solid art at every cell boundary.
  stripSeparatorLines(columns, image.height);
  stripSeparatorLines(rows, image.width);

  const columnCandidates = rankCandidates(columns);
  const rowCandidates = rankCandidates(rows);
  const best = choosePair(columnCandidates, rowCandidates);
  return {
    columns: best?.columns?.cells ?? null,
    rows: best?.rows?.cells ?? null,
  };
}

/**
 * A sheet with a transparent border needs no background color: alpha already
 * separates art from empty space. An opaque sheet (for example a white JPEG
 * export) is only treated as having a background when one border color covers
 * most of the border; otherwise a photo or full-bleed art would be sliced by
 * its own colors.
 */
function findOpaqueBackground(image: RgbaImage, alphaThreshold: number): Rgb | null {
  const { width, height, data } = image;
  const counts = new Map<number, number>();
  let transparent = 0;
  let total = 0;

  const visit = (x: number, y: number) => {
    const index = (y * width + x) * 4;
    total++;
    if (data[index + 3] <= alphaThreshold) {
      transparent++;
      return;
    }
    const key = (data[index] << 16) | (data[index + 1] << 8) | data[index + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  };

  for (let x = 0; x < width; x++) {
    visit(x, 0);
    visit(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    visit(0, y);
    visit(width - 1, y);
  }

  if (transparent > total * 0.6) return null;

  let bestKey = -1;
  let bestCount = 0;
  for (const [key, count] of counts) {
    if (count > bestCount) {
      bestKey = key;
      bestCount = count;
    }
  }
  if (bestKey < 0 || bestCount <= total * 0.5) return null;

  return {
    r: (bestKey >> 16) & 255,
    g: (bestKey >> 8) & 255,
    b: bestKey & 255,
  };
}

/**
 * A one-pixel line that spans the whole sheet, with empty space on both
 * sides, is a drawn border or grid line rather than sprite art. Clearing it
 * lets the grid underneath be detected instead of every cut looking occupied.
 */
function stripSeparatorLines(profile: Uint32Array, crossLength: number): void {
  for (let i = 0; i < profile.length; i++) {
    if (profile[i] < crossLength * 0.98) continue;
    const before = i > 0 ? profile[i - 1] : 0;
    const after = i < profile.length - 1 ? profile[i + 1] : 0;
    if (before < crossLength * 0.5 && after < crossLength * 0.5) profile[i] = 0;
  }
}

function rankCandidates(profile: Uint32Array): AxisCandidate[] {
  const length = profile.length;
  const maxCount = maxOf(profile);
  if (maxCount === 0) return [];

  const contentRuns = runsOfContent(profile);
  if (contentRuns.length === 0) return [];

  // One cluster with breathing room on at least one side is a single cell on
  // this axis (a strip). If it fills the axis, sprites may simply be touching,
  // so there is nothing to infer from this axis alone.
  if (contentRuns.length === 1) {
    const [start, end] = contentRuns[0];
    if (start === 0 && end === length - 1) return [];
    return [{ cells: 1, stride: length, score: SINGLE_CELL_SCORE }];
  }

  const centers = contentRuns.map(([start, end]) => (start + end) / 2);
  const gaps = centers.slice(1).map((center, index) => center - centers[index]);
  const medianGap = median(gaps);
  const mean = sumOf(profile) / length;
  const maxCells = Math.min(MAX_CELLS, Math.floor(length / MIN_CELL));
  const candidates: AxisCandidate[] = [];

  for (let cells = 2; cells <= maxCells; cells++) {
    const stride = length / cells;
    const radius = Math.max(2, Math.min(16, Math.round(stride * BOUNDARY_TOLERANCE)));

    // The empty cut nearest each ideal boundary decides how clean it is.
    let boundaryScore = 0;
    for (let cell = 1; cell < cells; cell++) {
      const cut = Math.round(cell * stride);
      let lowest = Number.POSITIVE_INFINITY;
      for (let i = Math.max(0, cut - radius); i <= Math.min(length - 1, cut + radius); i++) {
        if (profile[i] < lowest) lowest = profile[i];
      }
      boundaryScore += 1 - Math.min(1, lowest / (0.04 * maxCount));
    }
    boundaryScore /= cells - 1;

    let supported = 0;
    for (const gap of gaps) {
      const multiple = Math.max(1, Math.round(gap / stride));
      if (Math.abs(gap - multiple * stride) / stride <= PITCH_TOLERANCE) supported++;
    }
    const pitchSupport = gaps.length > 0 ? supported / gaps.length : 0;
    // The typical gap must match the pitch itself (or a true multiple such as
    // two cells with an empty one between), not half of it.
    const fundamental =
      Math.abs(medianGap - Math.max(1, Math.round(medianGap / stride)) * stride) / stride <=
      PITCH_TOLERANCE;

    let filled = 0;
    for (let cell = 0; cell < cells; cell++) {
      const from = Math.floor(cell * stride);
      const to = Math.min(length, Math.ceil((cell + 1) * stride));
      for (let i = from; i < to; i++) {
        if (profile[i] > 0) {
          filled++;
          break;
        }
      }
    }
    const coverage = filled / cells;

    const lag = Math.round(stride);
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < length; i++) {
      denominator += (profile[i] - mean) ** 2;
      if (i + lag < length) numerator += (profile[i] - mean) * (profile[i + lag] - mean);
    }
    const autocorrelation = denominator > 0 ? numerator / denominator : 0;

    if (boundaryScore < MIN_BOUNDARY_SCORE || !fundamental || coverage < MIN_COVERAGE) {
      continue;
    }

    const score =
      0.45 * boundaryScore +
      0.2 * pitchSupport +
      0.15 * (fundamental ? 1 : 0) +
      0.1 * Math.max(0, autocorrelation) +
      0.1 * coverage +
      (Number.isInteger(stride) ? 0.03 : 0);

    candidates.push({ cells, stride, score });
  }

  return candidates.sort((a, b) => b.score - a.score);
}

/**
 * Choose the column/row pair together: most sheets use square cells, so a
 * matching pitch on both axes can settle an axis that is ambiguous alone.
 */
function choosePair(
  columns: AxisCandidate[],
  rows: AxisCandidate[],
): { columns: AxisCandidate | null; rows: AxisCandidate | null } | null {
  const columnOptions: (AxisCandidate | null)[] = columns.length > 0 ? columns.slice(0, 6) : [null];
  const rowOptions: (AxisCandidate | null)[] = rows.length > 0 ? rows.slice(0, 6) : [null];

  let best: {
    columns: AxisCandidate | null;
    rows: AxisCandidate | null;
    total: number;
  } | null = null;

  for (const column of columnOptions) {
    for (const row of rowOptions) {
      if (!column && !row) continue;
      const square = column && row ? squareBonus(column.stride, row.stride) : 0;
      const total = (column?.score ?? 0) + (row?.score ?? 0) + square;
      if (!best || total > best.total) best = { columns: column, rows: row, total };
    }
  }

  return best;
}

function squareBonus(a: number, b: number): number {
  const difference = Math.abs(a - b) / Math.max(a, b);
  if (difference < 0.02) return 0.1;
  if (difference < 0.05) return 0.05;
  return 0;
}

/** Contiguous runs of non-empty positions. */
function runsOfContent(profile: Uint32Array): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i < profile.length; i++) {
    if (profile[i] > 0 && start === -1) start = i;
    if (profile[i] === 0 && start !== -1) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }
  if (start !== -1) runs.push([start, profile.length - 1]);
  return runs;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function maxOf(values: Uint32Array): number {
  let max = 0;
  for (const value of values) if (value > max) max = value;
  return max;
}

function sumOf(values: Uint32Array): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
