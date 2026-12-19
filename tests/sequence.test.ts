import { describe, expect, it } from 'vitest';
import { pingPongSequence } from '../src/lib/spritesheet/sequence';

describe('pingPongSequence', () => {
  it('leaves empty and short sequences alone', () => {
    expect(pingPongSequence([])).toEqual([]);
    expect(pingPongSequence([1])).toEqual([1]);
    expect(pingPongSequence([1, 2])).toEqual([1, 2]);
  });

  it('mirrors without repeating the endpoints', () => {
    expect(pingPongSequence([1, 2, 3])).toEqual([1, 2, 3, 2]);
    expect(pingPongSequence([1, 2, 3, 4])).toEqual([1, 2, 3, 4, 3, 2]);
  });
});
