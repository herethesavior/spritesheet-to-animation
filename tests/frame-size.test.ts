import { describe, expect, it } from 'vitest';
import {
  calculateFrameSize,
  type FrameSizeInput,
  formatDimension,
  formatFrameSize,
} from '../src/lib/spritesheet/frame-size';

const base: FrameSizeInput = {
  sheetWidth: 512,
  sheetHeight: 256,
  columns: 8,
  rows: 4,
  marginLeft: 0,
  marginRight: 0,
  marginTop: 0,
  marginBottom: 0,
  spacingX: 0,
  spacingY: 0,
};

function expectOk(input: Partial<FrameSizeInput>) {
  const outcome = calculateFrameSize({ ...base, ...input });
  if (!outcome.ok) throw new Error(outcome.issues.map((issue) => issue.message).join('; '));
  return outcome.value;
}

function expectIssues(input: Partial<FrameSizeInput>) {
  const outcome = calculateFrameSize({ ...base, ...input });
  if (outcome.ok) throw new Error('expected the input to be rejected');
  return outcome.issues;
}

describe('calculateFrameSize', () => {
  it('computes a basic grid without margins or spacing', () => {
    const value = expectOk({});
    expect(value.frameWidth).toBe(64);
    expect(value.frameHeight).toBe(64);
    expect(value.totalFrames).toBe(32);
    expect(value.fractional).toBe(false);
    expect(value.remainderX).toBe(0);
    expect(value.remainderY).toBe(0);
  });

  it('subtracts horizontal and vertical margins', () => {
    const value = expectOk({
      sheetWidth: 520,
      sheetHeight: 272,
      marginLeft: 4,
      marginRight: 4,
      marginTop: 4,
      marginBottom: 4,
    });
    expect(value.frameWidth).toBe(64);
    expect(value.frameHeight).toBe(66);
  });

  it('handles unequal margins on opposite sides', () => {
    const value = expectOk({
      sheetWidth: 520,
      sheetHeight: 272,
      marginLeft: 2,
      marginRight: 6,
      marginTop: 1,
      marginBottom: 7,
    });
    expect(value.frameWidth).toBe(64);
    expect(value.frameHeight).toBe(66);
  });

  it('subtracts spacing between cells', () => {
    const value = expectOk({ sheetWidth: 516, sheetHeight: 268, spacingX: 4, spacingY: 4 });
    expect(value.frameWidth).toBe(61);
    expect(value.frameHeight).toBe(64);
  });

  it('combines margins and spacing', () => {
    const value = expectOk({
      sheetWidth: 530,
      sheetHeight: 280,
      columns: 4,
      rows: 2,
      marginLeft: 1,
      marginRight: 1,
      marginTop: 2,
      marginBottom: 2,
      spacingX: 4,
      spacingY: 6,
    });
    // (530 - 1 - 1 - 3*4) / 4 = 129; (280 - 2 - 2 - 1*6) / 2 = 135
    expect(value.frameWidth).toBe(129);
    expect(value.frameHeight).toBe(135);
    expect(value.totalFrames).toBe(8);
  });

  it('keeps fractional frame sizes instead of rounding', () => {
    const value = expectOk({ sheetWidth: 510 });
    expect(value.frameWidth).toBe(63.75);
    expect(value.frameHeight).toBe(64);
    expect(value.fractional).toBe(true);
    expect(value.remainderX).toBe(6);
  });

  it('rejects zero sheet dimensions', () => {
    const issues = expectIssues({ sheetWidth: 0, sheetHeight: 0 });
    expect(issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(['sheetWidth', 'sheetHeight']),
    );
  });

  it('rejects negative margins and spacing', () => {
    const issues = expectIssues({ marginLeft: -1, spacingY: -2 });
    expect(issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(['marginLeft', 'spacingY']),
    );
  });

  it('rejects zero or fractional column and row counts', () => {
    expect(expectIssues({ columns: 0 }).map((issue) => issue.field)).toContain('columns');
    expect(expectIssues({ rows: 1.5 }).map((issue) => issue.field)).toContain('rows');
  });

  it('rejects margins larger than the sheet', () => {
    const issues = expectIssues({
      sheetWidth: 100,
      sheetHeight: 100,
      marginLeft: 50,
      marginRight: 50,
      marginTop: 60,
      marginBottom: 60,
    });
    expect(issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining(['marginLeft', 'marginTop']),
    );
  });

  it('rejects spacing that leaves no room for frames', () => {
    const issues = expectIssues({ sheetWidth: 64, columns: 8, spacingX: 20 });
    expect(issues.map((issue) => issue.field)).toContain('spacingX');
  });

  it('rejects frames smaller than one pixel', () => {
    const issues = expectIssues({ sheetWidth: 10, columns: 16 });
    expect(issues.map((issue) => issue.field)).toContain('columns');
  });
});

describe('formatting', () => {
  it('formats whole and fractional dimensions', () => {
    expect(formatDimension(64)).toBe('64');
    expect(formatDimension(63.75)).toBe('63.75');
    expect(formatDimension(33.333333)).toBe('33.33');
  });

  it('builds a copyable summary', () => {
    const input = { ...base, sheetWidth: 510 };
    const outcome = calculateFrameSize(input);
    if (!outcome.ok) throw new Error('expected a result');
    const text = formatFrameSize(input, outcome.value);
    expect(text).toContain('63.75 x 64 px');
    expect(text).toContain('Total frames: 32');
    expect(text).toContain('does not divide into whole-pixel frames');
  });
});
