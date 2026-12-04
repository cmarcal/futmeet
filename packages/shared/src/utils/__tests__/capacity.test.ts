import { describe, it, expect } from 'vitest';
import { splitByCapacity } from '../capacity.js';

const range = (count: number): number[] => Array.from({ length: count }, (_, index) => index + 1);

describe('splitByCapacity', () => {
  it('confirms everyone when there is no limit', () => {
    expect(splitByCapacity(range(5), null)).toEqual({ confirmed: range(5), waiting: [] });
  });

  it('confirms everyone when the list exactly fills the spots', () => {
    const { confirmed, waiting } = splitByCapacity(range(12), 12);
    expect(confirmed).toHaveLength(12);
    expect(waiting).toHaveLength(0);
  });

  it('puts the players past the limit in the waiting list, in order', () => {
    expect(splitByCapacity(range(14), 12)).toEqual({
      confirmed: range(12),
      waiting: [13, 14],
    });
  });

  it('puts everyone past a limit lower than the count in the waiting list', () => {
    expect(splitByCapacity(range(5), 2)).toEqual({ confirmed: [1, 2], waiting: [3, 4, 5] });
  });

  it('handles an empty list', () => {
    expect(splitByCapacity([], 12)).toEqual({ confirmed: [], waiting: [] });
    expect(splitByCapacity([], null)).toEqual({ confirmed: [], waiting: [] });
  });

  it('does not mutate its input', () => {
    const players = range(4);
    const { confirmed } = splitByCapacity(players, null);
    splitByCapacity(players, 2);
    expect(players).toEqual([1, 2, 3, 4]);
    expect(confirmed).not.toBe(players);
  });
});
