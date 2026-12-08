import { describe, it, expect } from 'vitest';
import { SPLIT_SAMPLES, TOLERANCE_TENTHS, splitByRating } from '../balancedSplit.js';
import type { Player } from '../../types/index.js';

const makePlayer = (name: string): Player => ({
  id: `id-${name}`,
  name,
  priority: false,
  timestamp: new Date(0),
});

const names = (n: number): Player[] => Array.from({ length: n }, (_, i) => makePlayer(`P${i + 1}`));

/** Small seeded generator (mulberry32) so draws repeat. */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

describe('splitByRating', () => {
  const side = (ratingSum: number, count: number) => ({
    ratingSum,
    count,
    roleCounts: new Map<string, number>(),
  });

  it('exposes the sampling constants', () => {
    expect(SPLIT_SAMPLES).toBe(200);
    expect(TOLERANCE_TENTHS).toBe(5);
  });

  it('gives the open places to each team and every player once', () => {
    const players = names(5);
    const [a, b] = splitByRating({
      players,
      open: [2, 3],
      placed: [side(0, 0), side(0, 0)],
      ratingOf: () => 50,
      random: seeded(1),
    });
    expect(a).toHaveLength(2);
    expect(b).toHaveLength(3);
    expect(new Set([...a, ...b].map((p) => p.id)).size).toBe(5);
  });

  it('counts the ratings already placed', () => {
    // Team A already holds 90, team B holds 10; two players of 50 and 50 cannot fix it, but the
    // pair 80 and 20 can: the 80 must go to team B.
    const players = [makePlayer('H'), makePlayer('L')];
    const rating = new Map([
      ['id-H', 80],
      ['id-L', 20],
    ]);
    const [a, b] = splitByRating({
      players,
      open: [1, 1],
      placed: [side(90, 1), side(10, 1)],
      ratingOf: (p) => rating.get(p.id)!,
      random: seeded(1),
    });
    expect(a.map((p) => p.name)).toEqual(['L']);
    expect(b.map((p) => p.name)).toEqual(['H']);
  });
});
