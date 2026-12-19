/** Frame-order helpers for the animation exports. */

/**
 * Forward then backward without repeating the endpoints: 1 2 3 2.
 * Sequences shorter than three frames have nothing to mirror.
 */
export function pingPongSequence<T>(items: T[]): T[] {
  if (items.length < 3) return items;
  return [...items, ...items.slice(1, -1).reverse()];
}
