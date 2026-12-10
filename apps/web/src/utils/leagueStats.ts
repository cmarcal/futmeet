import type { LeaguePlayerStats } from '@futmeet/shared/types';

/** One line of a ranking: higher `value` first, equal values share the position (1, 1, 3). */
export interface RankedEntry {
  playerId: string;
  /** What the ranking sorts by. */
  value: number;
  position: number;
  /** Text shown in the row's value cell. */
  label: string;
  /** Small text under the name. */
  detail: string;
}

type Draft = Omit<RankedEntry, 'position'>;

const plural = (count: number, one: string, many: string): string =>
  count === 1 ? `1 ${one}` : `${count} ${many}`;

/** Best first; ties keep roster order (the input order) and share their position. */
const rank = (drafts: Draft[]): RankedEntry[] => {
  const sorted = [...drafts].sort((a, b) => b.value - a.value);
  return sorted.map((entry) => {
    const position = sorted.findIndex((other) => other.value === entry.value) + 1;
    return { ...entry, position };
  });
};

/** 1.5 -> "1,5": one decimal with a comma, like the grades. */
export const formatDecimal = (value: number): string => value.toFixed(1).replace('.', ',');

/** Top scorers: players with at least one goal. Players with none are left out. */
export const rankScorers = (stats: readonly LeaguePlayerStats[]): RankedEntry[] =>
  rank(
    stats
      .filter((s) => s.goals > 0)
      .map((s) => ({
        playerId: s.playerId,
        value: s.goals,
        label: String(s.goals),
        detail: plural(s.goalRounds, 'rodada com gols anotados', 'rodadas com gols anotados'),
      }))
  );

/** Top assisters: players with at least one assist. */
export const rankAssisters = (stats: readonly LeaguePlayerStats[]): RankedEntry[] =>
  rank(
    stats
      .filter((s) => s.assists > 0)
      .map((s) => ({
        playerId: s.playerId,
        value: s.assists,
        label: String(s.assists),
        detail: plural(
          s.assistRounds,
          'rodada com assistências anotadas',
          'rodadas com assistências anotadas'
        ),
      }))
  );

/**
 * Goals divided by the rounds where goals were recorded. A player with no recorded round has no average and is
 * left out, so rounds nobody typed never count as zero goals.
 */
export const rankGoalsPerGame = (stats: readonly LeaguePlayerStats[]): RankedEntry[] =>
  rank(
    stats
      .filter((s) => s.goalRounds > 0)
      .map((s) => ({
        playerId: s.playerId,
        value: s.goals / s.goalRounds,
        label: formatDecimal(s.goals / s.goalRounds),
        detail: `${plural(s.goals, 'gol', 'gols')} em ${plural(s.goalRounds, 'rodada', 'rodadas')}`,
      }))
  );

/** Share of the rounds held that the player was in, as a whole percent. Nothing to rank before the first round. */
export const rankAttendance = (
  stats: readonly LeaguePlayerStats[],
  roundsHeld: number
): RankedEntry[] => {
  if (roundsHeld <= 0) return [];
  return rank(
    stats.map((s) => {
      const percent = Math.round((100 * s.played) / roundsHeld);
      return {
        playerId: s.playerId,
        value: s.played,
        label: `${percent}%`,
        detail: `${s.played} de ${plural(roundsHeld, 'rodada', 'rodadas')}`,
      };
    })
  );
};
