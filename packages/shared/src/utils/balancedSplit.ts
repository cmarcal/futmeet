import type { Player } from '../types/index.js';

/** How many random splits are tried for one group of two teams. Tuned with the balance tests. */
export const SPLIT_SAMPLES = 200;

/** A split counts as good enough when its rating gap is at most the best gap plus this, in tenths. */
export const TOLERANCE_TENTHS = 5;

/**
 * Among the good splits, one counts as equal on roles to the best when its role difference is at
 * most the best plus this. One player moved to the other team changes the difference by 2, so this
 * lets a re-draw vary while a split that stacks a whole role on one team stays out.
 */
export const ROLE_TOLERANCE = 2;

const NO_ROLE = 'none';
const EPSILON = 1e-9;

/** What a team already holds before the split: the sum of its ratings in tenths and its role counts. */
export interface PlacedSide {
  ratingSum: number;
  count: number;
  roleCounts: ReadonlyMap<string, number>;
}

export interface SplitInput {
  /** The players still to place, in any order. Their total equals `open[0] + open[1]`. */
  players: Player[];
  /** Places left in each of the two teams. */
  open: [number, number];
  placed: [PlacedSide, PlacedSide];
  /** Rating in tenths of a player in this draw. */
  ratingOf: (player: Player) => number;
  random: () => number;
}

const shuffled = <T>(items: T[], random: () => number): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
};

const average = (sum: number, size: number): number => (size === 0 ? 0 : sum / size);

const roleImbalance = (counts: [Map<string, number>, Map<string, number>]): number => {
  const roles = new Set([...counts[0].keys(), ...counts[1].keys()]);
  let total = 0;
  for (const role of roles) {
    total += Math.abs((counts[0].get(role) ?? 0) - (counts[1].get(role) ?? 0));
  }
  return total;
};

interface Candidate {
  first: Player[];
  second: Player[];
  gap: number;
  imbalance: number;
}

/**
 * Splits `players` between two teams so that the averages of the two teams' ratings are close.
 * It draws SPLIT_SAMPLES random splits, keeps those whose gap is within TOLERANCE_TENTHS of the best
 * one, then keeps those whose role difference between the teams is within ROLE_TOLERANCE of the
 * fewest, and picks one of those at random. Everything random comes from `random`.
 */
export const splitByRating = ({
  players,
  open,
  placed,
  ratingOf,
  random,
}: SplitInput): [Player[], Player[]] => {
  const sizes = [placed[0].count + open[0], placed[1].count + open[1]];
  const candidates: Candidate[] = [];

  for (let n = 0; n < SPLIT_SAMPLES; n++) {
    const order = shuffled(players, random);
    const first = order.slice(0, open[0]);
    const second = order.slice(open[0]);
    const sums = [
      placed[0].ratingSum + first.reduce((s, p) => s + ratingOf(p), 0),
      placed[1].ratingSum + second.reduce((s, p) => s + ratingOf(p), 0),
    ];
    const counts: [Map<string, number>, Map<string, number>] = [
      new Map(placed[0].roleCounts),
      new Map(placed[1].roleCounts),
    ];
    first.forEach((p) =>
      counts[0].set(p.role ?? NO_ROLE, (counts[0].get(p.role ?? NO_ROLE) ?? 0) + 1)
    );
    second.forEach((p) =>
      counts[1].set(p.role ?? NO_ROLE, (counts[1].get(p.role ?? NO_ROLE) ?? 0) + 1)
    );

    candidates.push({
      first,
      second,
      gap: Math.abs(average(sums[0], sizes[0]) - average(sums[1], sizes[1])),
      imbalance: roleImbalance(counts),
    });
  }

  const bestGap = Math.min(...candidates.map((c) => c.gap));
  const good = candidates.filter((c) => c.gap <= bestGap + TOLERANCE_TENTHS + EPSILON);
  const bestImbalance = Math.min(...good.map((c) => c.imbalance));
  const near = good.filter((c) => c.imbalance <= bestImbalance + ROLE_TOLERANCE);
  const pick = near[Math.floor(random() * near.length)]!;
  return [pick.first, pick.second];
};
