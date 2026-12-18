import { describe, expect, it } from 'vitest';
import { buildRowTags } from '../src/lib/spritesheet/tags';

const base = { columns: 4, rows: 3, frameCount: 12, eligible: true };

describe('buildRowTags', () => {
  it('creates one forward tag per row', () => {
    expect(buildRowTags({ ...base, names: 'idle, walk, jump' })).toEqual([
      { name: 'idle', from: 0, to: 3, direction: 'forward' },
      { name: 'walk', from: 4, to: 7, direction: 'forward' },
      { name: 'jump', from: 8, to: 11, direction: 'forward' },
    ]);
  });

  it('falls back to row_N for missing names', () => {
    const tags = buildRowTags({ ...base, names: 'idle' });
    expect(tags.map((tag) => tag.name)).toEqual(['idle', 'row_2', 'row_3']);
  });

  it('clamps the last row to the available frames', () => {
    const tags = buildRowTags({ ...base, rows: 3, frameCount: 10, names: 'a, b, c' });
    expect(tags[2]).toEqual({ name: 'c', from: 8, to: 9, direction: 'forward' });
  });

  it('returns nothing when names are blank', () => {
    expect(buildRowTags({ ...base, names: '   ' })).toEqual([]);
  });

  it('returns nothing when tags cannot map to contiguous frames', () => {
    expect(buildRowTags({ ...base, names: 'idle, walk', eligible: false })).toEqual([]);
  });

  it('stops when a row has no frames', () => {
    const tags = buildRowTags({ ...base, rows: 5, frameCount: 4, names: 'a, b, c, d, e' });
    expect(tags).toHaveLength(1);
  });
});
