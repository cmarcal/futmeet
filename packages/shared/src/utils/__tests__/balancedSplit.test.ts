import { describe, it, expect } from 'vitest';
import {
  ROLE_TOLERANCE,
  SPLIT_SAMPLES,
  TOLERANCE_TENTHS,
  splitByRating,
} from '../balancedSplit.js';
import type { Player, PlayerRole } from '../../types/index.js';

const makePlayer = (name: string, role?: PlayerRole): Player => ({
  id: `id-${name}`,
  name,
  priority: false,
  timestamp: new Date(0),
  ...(role ? { role } : {}),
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
    expect(ROLE_TOLERANCE).toBe(2);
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

  describe('role preference', () => {
    // Equal ratings, so every split ties on rating and only the roles decide. With D1, D2, A1 and M1
    // in two teams of two, the best splits put the defenders apart (role difference 2). Putting both
    // defenders together has a role difference of 4, which is exactly the best plus the tolerance.
    const list = [
      makePlayer('D1', 'defender'),
      makePlayer('D2', 'defender'),
      makePlayer('A1', 'attacker'),
      makePlayer('M1', 'midfielder'),
    ];
    const splitWith = (seed: number) =>
      splitByRating({
        players: list,
        open: [2, 2],
        placed: [side(0, 0), side(0, 0)],
        ratingOf: () => 60,
        random: seeded(seed),
      });
    const defendersTogether = ([a]: [Player[], Player[]]): boolean =>
      a.filter((p) => p.role === 'defender').length !== 1;

    it('sometimes picks a split that is slightly worse on roles, so a re-draw varies', () => {
      const results = Array.from({ length: 60 }, (_, i) => splitWith(i + 1));
      expect(results.some(defendersTogether)).toBe(true);
      expect(results.some((r) => !defendersTogether(r))).toBe(true);
    });

    it('never picks a split worse than the role tolerance', () => {
      // Both defenders and both attackers together is a role difference of 8, past the tolerance.
      const four = [
        makePlayer('D1', 'defender'),
        makePlayer('D2', 'defender'),
        makePlayer('A1', 'attacker'),
        makePlayer('A2', 'attacker'),
      ];
      for (let seed = 1; seed <= 60; seed++) {
        const [a] = splitByRating({
          players: four,
          open: [2, 2],
          placed: [side(0, 0), side(0, 0)],
          ratingOf: () => 60,
          random: seeded(seed),
        });
        expect(a.filter((p) => p.role === 'defender')).toHaveLength(1);
      }
    });
  });
});
