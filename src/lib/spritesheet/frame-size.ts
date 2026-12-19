export interface FrameSizeInput {
  /** Sheet width in pixels. */
  sheetWidth: number;
  /** Sheet height in pixels. */
  sheetHeight: number;
  columns: number;
  rows: number;
  marginLeft: number;
  marginRight: number;
  marginTop: number;
  marginBottom: number;
  /** Gap between columns. */
  spacingX: number;
  /** Gap between rows. */
  spacingY: number;
}

export interface FrameSize {
  /** Exact frame width; may be fractional when the grid does not divide evenly. */
  frameWidth: number;
  /** Exact frame height; may be fractional when the grid does not divide evenly. */
  frameHeight: number;
  totalFrames: number;
  /** Leftover pixels after the last whole frame, per axis. */
  remainderX: number;
  remainderY: number;
  /** True when a frame dimension is not a whole pixel. */
  fractional: boolean;
}

export interface FrameSizeIssue {
  field: keyof FrameSizeInput;
  message: string;
}

export type FrameSizeOutcome =
  { ok: true; value: FrameSize } | { ok: false; issues: FrameSizeIssue[] };

function requireInteger(
  value: number,
  field: keyof FrameSizeInput,
  label: string,
  min: number,
  issues: FrameSizeIssue[],
): boolean {
  if (!Number.isFinite(value) || Math.floor(value) !== value) {
    issues.push({ field, message: `${label} must be a whole number.` });
    return false;
  }
  if (value < min) {
    issues.push({ field, message: `${label} must be at least ${min}.` });
    return false;
  }
  return true;
}

/**
 * Frame dimensions for a regular grid, keeping fractional results exact.
 *
 * Unlike the slicing pipeline (which must produce whole pixels and reports
 * leftovers), the calculator shows the exact division so an author can see
 * that, for example, 510 px over 8 columns is 63.75 px per frame.
 */
export function calculateFrameSize(input: FrameSizeInput): FrameSizeOutcome {
  const issues: FrameSizeIssue[] = [];

  const widthOk = requireInteger(input.sheetWidth, 'sheetWidth', 'Sheet width', 1, issues);
  const heightOk = requireInteger(input.sheetHeight, 'sheetHeight', 'Sheet height', 1, issues);
  const columnsOk = requireInteger(input.columns, 'columns', 'Columns', 1, issues);
  const rowsOk = requireInteger(input.rows, 'rows', 'Rows', 1, issues);
  const marginLeftOk = requireInteger(input.marginLeft, 'marginLeft', 'Left margin', 0, issues);
  const marginRightOk = requireInteger(input.marginRight, 'marginRight', 'Right margin', 0, issues);
  const marginTopOk = requireInteger(input.marginTop, 'marginTop', 'Top margin', 0, issues);
  const marginBottomOk = requireInteger(
    input.marginBottom,
    'marginBottom',
    'Bottom margin',
    0,
    issues,
  );
  const spacingXOk = requireInteger(input.spacingX, 'spacingX', 'Horizontal spacing', 0, issues);
  const spacingYOk = requireInteger(input.spacingY, 'spacingY', 'Vertical spacing', 0, issues);

  if (
    !widthOk ||
    !heightOk ||
    !columnsOk ||
    !rowsOk ||
    !marginLeftOk ||
    !marginRightOk ||
    !marginTopOk ||
    !marginBottomOk ||
    !spacingXOk ||
    !spacingYOk
  ) {
    return { ok: false, issues };
  }

  const usableWidth = input.sheetWidth - input.marginLeft - input.marginRight;
  const usableHeight = input.sheetHeight - input.marginTop - input.marginBottom;

  if (usableWidth <= 0) {
    issues.push({
      field: 'marginLeft',
      message: 'Left and right margins leave no room inside the sheet.',
    });
  }
  if (usableHeight <= 0) {
    issues.push({
      field: 'marginTop',
      message: 'Top and bottom margins leave no room inside the sheet.',
    });
  }

  const widthForFrames = usableWidth - input.spacingX * (input.columns - 1);
  const heightForFrames = usableHeight - input.spacingY * (input.rows - 1);

  if (usableWidth > 0 && widthForFrames <= 0) {
    issues.push({
      field: 'spacingX',
      message: 'Horizontal spacing is too large for this sheet and column count.',
    });
  }
  if (usableHeight > 0 && heightForFrames <= 0) {
    issues.push({
      field: 'spacingY',
      message: 'Vertical spacing is too large for this sheet and row count.',
    });
  }

  if (widthForFrames > 0 && widthForFrames < input.columns) {
    issues.push({
      field: 'columns',
      message: 'Frames would be smaller than one pixel wide. Reduce columns, margins, or spacing.',
    });
  }
  if (heightForFrames > 0 && heightForFrames < input.rows) {
    issues.push({
      field: 'rows',
      message: 'Frames would be smaller than one pixel tall. Reduce rows, margins, or spacing.',
    });
  }

  if (issues.length > 0) return { ok: false, issues };

  const frameWidth = widthForFrames / input.columns;
  const frameHeight = heightForFrames / input.rows;
  const remainderX = widthForFrames % input.columns;
  const remainderY = heightForFrames % input.rows;

  return {
    ok: true,
    value: {
      frameWidth,
      frameHeight,
      totalFrames: input.columns * input.rows,
      remainderX,
      remainderY,
      fractional: !Number.isInteger(frameWidth) || !Number.isInteger(frameHeight),
    },
  };
}

/** Up to two decimals, without trailing zeros. */
export function formatDimension(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}

/** Plain-text summary, used by the copy button. */
export function formatFrameSize(input: FrameSizeInput, value: FrameSize): string {
  const lines = [
    `Frame size: ${formatDimension(value.frameWidth)} x ${formatDimension(value.frameHeight)} px`,
    `Total frames: ${value.totalFrames} (${input.columns} columns x ${input.rows} rows)`,
  ];
  if (value.fractional) {
    lines.push('Note: the grid does not divide into whole-pixel frames.');
  }
  return lines.join('\n');
}
