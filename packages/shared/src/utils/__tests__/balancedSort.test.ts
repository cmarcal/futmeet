import { describe, it, expect } from 'vitest';
import { sortTeams } from '../teamSorter.js';
import { TOLERANCE_TENTHS } from '../balancedSplit.js';
import type { Player, PlayerRole } from '../../types/index.js';

const makePlayer = (name: string, priority = false, role?: PlayerRole): Player => ({
  id: `id-${name}`,
  name,
  priority,
  timestamp: new Date(0),
  ...(role ? { role } : {}),
});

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

/** Team contents by name, without the random team ids. */
const shape = (teams: ReturnType<typeof sortTeams>): string[][] =>
  teams.map((t) => t.players.map((p) => p.id));

const names = (n: number, prefix = 'P'): Player[] =>
  Array.from({ length: n }, (_, i) => makePlayer(`${prefix}${i + 1}`));

const TEN = [90, 85, 80, 70, 65, 60, 50, 45, 40, 30];

const tenPlayers = (): Player[] => names(10);
const tenRatings = (players: Player[]): Map<string, number> =>
  new Map(players.map((p, i) => [p.id, TEN[i]!]));

const teamSum = (team: { players: Player[] }, ratings: Map<string, number>): number =>
  team.players.reduce((s, p) => s + (ratings.get(p.id) ?? 0), 0);

const averageGap = (teams: ReturnType<typeof sortTeams>, ratings: Map<string, number>): number =>
  Math.abs(
    teamSum(teams[0]!, ratings) / teams[0]!.players.length -
      teamSum(teams[1]!, ratings) / teams[1]!.players.length
  );

/** The smallest possible gap for 10 players in teams of 5, by brute force. */
const bestPossibleGap = (ratings: number[]): number => {
  const total = ratings.reduce((s, r) => s + r, 0);
  let best = Infinity;
  for (let mask = 0; mask < 1 << ratings.length; mask++) {
    let size = 0;
    let sum = 0;
    ratings.forEach((r, i) => {
      if (mask & (1 << i)) {
        size++;
        sum += r;
      }
    });
    if (size !== ratings.length / 2) continue;
    best = Math.min(best, Math.abs(sum - (total - sum)) / size);
  }
  return best;
};

describe('sortTeams without a usable rating map', () => {
  const inputs: { label: string; players: () => Player[]; teams: number; per?: number }[] = [
    { label: '2 teams', players: () => names(10), teams: 2 },
    { label: '3 teams, odd count', players: () => names(11), teams: 3 },
    { label: '4 teams', players: () => names(16), teams: 4 },
    { label: 'playersPerTeam', players: () => names(13), teams: 3, per: 5 },
    {
      label: 'priority, goalkeepers and roles',
      players: () => [
        makePlayer('S1', true, 'attacker'),
        makePlayer('S2', true),
        makePlayer('S3', true, 'defender'),
        makePlayer('G1', false, 'goalkeeper'),
        ...names(8).map((p, i) => ({
          ...p,
          role: (['defender', 'midfielder', 'attacker'] as const)[i % 3],
        })),
      ],
      teams: 4,
    },
  ];

  for (const { label, players, teams, per } of inputs) {
    it(`gives the same teams as no ratings (${label})`, () => {
      const list = players();
      const base = shape(sortTeams(list, teams, per, seeded(7)));
      expect(shape(sortTeams(list, teams, per, seeded(7), undefined))).toEqual(base);
      expect(shape(sortTeams(list, teams, per, seeded(7), new Map()))).toEqual(base);
      expect(shape(sortTeams(list, teams, per, seeded(7), new Map([[list[0]!.id, 90]])))).toEqual(
        base
      );
    });
  }

  it('ignores ratings of goalkeepers when counting rated players', () => {
    const list = [makePlayer('G', false, 'goalkeeper'), ...names(6)];
    const base = shape(sortTeams(list, 2, undefined, seeded(3)));
    const ratings = new Map([
      [list[0]!.id, 90],
      [list[1]!.id, 80],
    ]);
    expect(shape(sortTeams(list, 2, undefined, seeded(3), ratings))).toEqual(base);
  });
});

describe('sortTeams balanced by ratings', () => {
  it('keeps goalkeepers out of the teams and ignores their rating', () => {
    const list = [makePlayer('G', false, 'goalkeeper'), ...names(8)];
    const ratings = new Map(list.map((p) => [p.id, p.role ? 100 : 50] as const));
    const teams = sortTeams(list, 2, undefined, seeded(1), ratings);
    expect(teams.flatMap((t) => t.players.map((p) => p.id))).not.toContain(list[0]!.id);
    expect(teams[0]!.players).toHaveLength(4);
    expect(teams[1]!.players).toHaveLength(4);
  });

  it('is deterministic for a fixed random', () => {
    const list = tenPlayers();
    const ratings = tenRatings(list);
    expect(shape(sortTeams(list, 2, undefined, seeded(5), ratings))).toEqual(
      shape(sortTeams(list, 2, undefined, seeded(5), ratings))
    );
  });

  it('never exceeds the best possible gap plus the tolerance and beats the default draw', () => {
    const list = tenPlayers();
    const ratings = tenRatings(list);
    const best = bestPossibleGap(TEN);
    let balanced = 0;
    let plain = 0;
    const draws = 200;
    for (let seed = 1; seed <= draws; seed++) {
      const withRatings = sortTeams(list, 2, undefined, seeded(seed), ratings);
      balanced += averageGap(withRatings, ratings);
      plain += averageGap(sortTeams(list, 2, undefined, seeded(seed)), ratings);
      expect(averageGap(withRatings, ratings)).toBeLessThanOrEqual(best + TOLERANCE_TENTHS + 1e-9);
    }
    expect(balanced / draws).toBeLessThan(plain / draws / 2);
  });

  it('gives different splits for different seeds when several are within tolerance', () => {
    const list = tenPlayers();
    const ratings = tenRatings(list);
    const splits = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      splits.add(JSON.stringify(shape(sortTeams(list, 2, undefined, seeded(seed), ratings))));
    }
    expect(splits.size).toBeGreaterThan(1);
  });

  it('treats unrated players as the mean of the rated ones', () => {
    const list = names(8);
    // Four rated players with the same rating, four unrated: any split is equally good, sizes hold.
    const ratings = new Map(list.slice(0, 4).map((p) => [p.id, 60] as const));
    const teams = sortTeams(list, 2, undefined, seeded(2), ratings);
    expect(teams[0]!.players).toHaveLength(4);
    expect(teams[1]!.players).toHaveLength(4);
  });

  it('counts an unrated player at the mean when balancing', () => {
    // Rated: 90, 10, 50 (mean 50). The unrated player counts as 50, so 90+10 against 50+50 is even.
    const list = names(4);
    const ratings = new Map([
      [list[0]!.id, 90],
      [list[1]!.id, 10],
      [list[2]!.id, 50],
    ]);
    for (let seed = 1; seed <= 20; seed++) {
      const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
      expect(averageGap(teams, new Map([...ratings, [list[3]!.id, 50]]))).toBeLessThanOrEqual(
        TOLERANCE_TENTHS
      );
    }
  });

  it('keeps the groups of the list order with 4 teams', () => {
    const list = [makePlayer('S1', true), makePlayer('S2', true), ...names(14)];
    const ratings = new Map(list.map((p, i) => [p.id, 20 + ((i * 37) % 70)] as const));
    const plain = sortTeams(list, 4, undefined, seeded(9));
    const balanced = sortTeams(list, 4, undefined, seeded(9), ratings);
    const group = (teams: typeof plain, from: number): string[] =>
      teams
        .slice(from, from + 2)
        .flatMap((t) => t.players.map((p) => p.id))
        .sort();
    expect(group(balanced, 0)).toEqual(group(plain, 0));
    expect(group(balanced, 2)).toEqual(group(plain, 2));
    expect(balanced.map((t) => t.players.length)).toEqual(plain.map((t) => t.players.length));
  });

  it('still deals the first match priority players to both teams and counts their rating', () => {
    const stars = [makePlayer('S1', true), makePlayer('S2', true), makePlayer('S3', true)];
    const list = [...stars, ...names(7)];
    const ratings = new Map(list.map((p, i) => [p.id, i < 3 ? 90 : 40] as const));
    for (let seed = 1; seed <= 20; seed++) {
      const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
      const counts = teams.map((t) => t.players.filter((p) => p.priority).length);
      expect(Math.abs(counts[0]! - counts[1]!)).toBe(1);
      // 3 stars split 2 and 1, so the star ratings are in the sums: the gap is that of 90 against 40
      // spread over 5 places each, and no other split of the 40s changes it.
      expect(averageGap(teams, ratings)).toBeCloseTo(10, 9);
    }
  });

  describe('when every player is starred, like a league round', () => {
    const starred = (count: number): Player[] =>
      Array.from({ length: count }, (_, i) => makePlayer(`S${i + 1}`, true));

    it('balances the starred players between the first two teams by rating', () => {
      const list = starred(10);
      const ratings = new Map(list.map((p, i) => [p.id, TEN[i]!] as const));
      for (let seed = 1; seed <= 30; seed++) {
        const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
        expect(teams.map((t) => t.players.length)).toEqual([5, 5]);
        expect(averageGap(teams, ratings)).toBeLessThanOrEqual(10);
      }
    });

    it('fills the team sizes and gives the extra star to either team when the sizes are equal', () => {
      const odd = starred(7);
      const oddRatings = new Map(odd.map((p, i) => [p.id, 40 + i * 5] as const));
      for (let seed = 1; seed <= 20; seed++) {
        const teams = sortTeams(odd, 2, undefined, seeded(seed), oddRatings);
        expect(teams.map((t) => t.players.length)).toEqual([4, 3]);
      }
      // Three stars among ten players: 2 and 1, and the extra one lands on either team.
      const list = [...starred(3), ...names(7)];
      const ratings = new Map(list.map((p, i) => [p.id, 90 - i * 5] as const));
      const extraTeam = new Set<number>();
      for (let seed = 1; seed <= 40; seed++) {
        const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
        const counts = teams.map((t) => t.players.filter((p) => p.priority).length);
        expect(counts.slice().sort()).toEqual([1, 2]);
        extraTeam.add(counts[0]! > counts[1]! ? 0 : 1);
      }
      expect(extraTeam).toEqual(new Set([0, 1]));
    });

    it('respects the team sizes when the teams differ in size', () => {
      const list = starred(5);
      const ratings = new Map(list.map((p, i) => [p.id, 30 + i * 10] as const));
      for (let seed = 1; seed <= 20; seed++) {
        const teams = sortTeams(list, 2, 3, seeded(seed), ratings);
        expect(teams.map((t) => t.players.length)).toEqual([3, 2]);
      }
    });

    it('still lets rotating players fill the places the stars leave', () => {
      const list = [...starred(4), ...names(6)];
      const ratings = new Map(list.map((p, i) => [p.id, 90 - i * 5] as const));
      for (let seed = 1; seed <= 20; seed++) {
        const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
        expect(teams.map((t) => t.players.length)).toEqual([5, 5]);
        expect(teams.map((t) => t.players.filter((p) => p.priority).length)).toEqual([2, 2]);
        expect(averageGap(teams, ratings)).toBeLessThanOrEqual(10);
      }
    });
  });

  it('puts later priority players in Time 3 then Time 4 in list order', () => {
    const stars = Array.from({ length: 6 }, (_, i) => makePlayer(`S${i + 1}`, true));
    const list = [...stars, ...names(6)];
    const ratings = new Map(list.map((p, i) => [p.id, 30 + i * 5] as const));
    const teams = sortTeams(list, 4, undefined, seeded(4), ratings);
    // 12 players, 3 per team: the first group takes all 6 stars, so none are left for Time 3 and 4.
    expect(
      teams
        .slice(0, 2)
        .flatMap((t) => t.players)
        .every((p) => p.priority)
    ).toBe(true);
    expect(
      teams
        .slice(2)
        .flatMap((t) => t.players)
        .some((p) => p.priority)
    ).toBe(false);

    const more = [
      ...Array.from({ length: 8 }, (_, i) => makePlayer(`T${i + 1}`, true)),
      ...names(4),
    ];
    const ratings2 = new Map(more.map((p, i) => [p.id, 30 + i * 5] as const));
    const result = sortTeams(more, 4, undefined, seeded(4), ratings2);
    expect(result[2]!.players.slice(0, 2).map((p) => p.name)).toEqual(['T7', 'T8']);
    expect(result[2]!.players).toHaveLength(3);
    expect(result[3]!.players).toHaveLength(3);
  });

  it('prefers the split with fewer role differences among equally good ones', () => {
    // Every rating equal: all splits tie on rating, so the role tie-break decides.
    const list = [
      makePlayer('D1', false, 'defender'),
      makePlayer('D2', false, 'defender'),
      makePlayer('A1', false, 'attacker'),
      makePlayer('A2', false, 'attacker'),
    ];
    const ratings = new Map(list.map((p) => [p.id, 60] as const));
    for (let seed = 1; seed <= 20; seed++) {
      const teams = sortTeams(list, 2, undefined, seeded(seed), ratings);
      for (const team of teams) {
        expect(team.players.filter((p) => p.role === 'defender')).toHaveLength(1);
      }
    }
  });

  it('handles edge cases', () => {
    const ratings = new Map([['id-P1', 50]]);
    expect(sortTeams(names(4), 1, undefined, seeded(1), ratings)).toEqual([]);
    expect(sortTeams([], 2, undefined, seeded(1), ratings).map((t) => t.players)).toEqual([[], []]);
    const one = sortTeams(names(1), 2, undefined, seeded(1), new Map([['id-P1', 50]]));
    expect(one.flatMap((t) => t.players)).toHaveLength(1);
    const equal = names(6);
    const same = new Map(equal.map((p) => [p.id, 70] as const));
    const teams = sortTeams(equal, 2, undefined, seeded(1), same);
    expect(teams.map((t) => t.players.length)).toEqual([3, 3]);
  });

  it('fills a trailing group of one team in list order', () => {
    const list = names(5);
    const ratings = new Map(list.map((p, i) => [p.id, 20 + i * 10] as const));
    const teams = sortTeams(list, 3, 2, seeded(1), ratings);
    expect(teams.map((t) => t.players.length)).toEqual([2, 2, 1]);
    expect(teams[2]!.players.map((p) => p.name)).toEqual(['P5']);
  });
});

describe('balance quality', () => {
  it('averages under 4 tenths of gap on the ten-player sample (about 2.8 measured, 9.7 without ratings)', () => {
    const list = tenPlayers();
    const ratings = tenRatings(list);
    let balanced = 0;
    let plain = 0;
    for (let seed = 1; seed <= 200; seed++) {
      balanced += averageGap(sortTeams(list, 2, undefined, seeded(seed), ratings), ratings);
      plain += averageGap(sortTeams(list, 2, undefined, seeded(seed)), ratings);
    }
    expect(balanced / 200).toBeLessThan(4);
    expect(plain / 200).toBeGreaterThan(8);
  });
});
