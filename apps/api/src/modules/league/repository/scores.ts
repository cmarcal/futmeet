import type { Db } from '@core/framework/d1/index.js';
import type {
  HistoryRound,
  LeagueHistory,
  LeagueRound,
  LeagueRoundPlayerRow,
  LeagueRoundRow,
  LeagueScore,
  LeagueScoreInput,
  LeagueScoreRow,
  PlayerAverageRow,
  PlayerStatsRow,
} from '@modules/league/entity/index.js';
import { LeagueRoundQuery, rowToRound } from '@modules/league/query/rounds.js';
import { LeagueScoreQuery } from '@modules/league/query/scores.js';

export type ScoreWriteResult =
  | { ok: true; data: HistoryRound }
  | {
      ok: false;
      reason: 'league_not_found' | 'round_not_found' | 'round_locked' | 'player_not_eligible';
    };

/** The highest grade of the round and every player who has it; null when nobody was graded. */
export const bestOfWeek = (scores: LeagueScore[]): HistoryRound['bestOfWeek'] => {
  if (scores.length === 0) return null;
  const valueTenths = Math.max(...scores.map((s) => s.valueTenths));
  return {
    playerIds: scores.filter((s) => s.valueTenths === valueTenths).map((s) => s.playerId),
    valueTenths,
  };
};

const toHistoryRound = (
  round: LeagueRound,
  rows: LeagueScoreRow[],
  playerRows: LeagueRoundPlayerRow[]
): HistoryRound => {
  const scores = rows
    .filter((row) => row.round_id === round.id)
    .map((row) => ({
      playerId: row.player_id,
      valueTenths: row.value_tenths,
      goals: row.goals,
      assists: row.assists,
    }));
  const playerIds = playerRows
    .filter((row) => row.round_id === round.id)
    .map((row) => row.player_id);
  return { ...round, playerIds, scores, bestOfWeek: bestOfWeek(scores) };
};

/** D1 has no interactive transaction: a grade write is one `db.batch`, atomic. See ADR 20261129-021. */
export class LeagueScoreRepository {
  private readonly q: LeagueScoreQuery;
  private readonly rounds: LeagueRoundQuery;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date()
  ) {
    this.q = new LeagueScoreQuery(db);
    this.rounds = new LeagueRoundQuery(db);
  }

  /**
   * One batch: the upserts, the deletes, then the reads. Both writes carry the eligibility check and the newest-round check, so one
   * ineligible player or a closed round writes nothing. When the check fails, the reads tell the league apart from the round.
   */
  async write(
    ownerUserId: string,
    leagueId: string,
    roundId: string,
    scores: LeagueScoreInput[]
  ): Promise<ScoreWriteResult> {
    const [, , eligible, round, graded, players, locked] = await this.db.batch<
      LeagueRoundRow | LeagueScoreRow | LeagueRoundPlayerRow
    >([
      this.q.upsertScores(roundId, leagueId, ownerUserId, scores, this.now().toISOString()),
      this.q.deleteScores(roundId, leagueId, ownerUserId, scores),
      this.q.selectEligible(roundId, leagueId, ownerUserId, scores),
      this.q.selectRound(roundId, leagueId, ownerUserId),
      this.q.selectRoundScores(roundId),
      this.q.selectRoundPlayers(roundId),
      this.q.selectLocked(roundId),
    ]);
    const roundRow = round!.results[0] as LeagueRoundRow | undefined;
    if (!roundRow) return { ok: false, reason: await this.missing(ownerUserId, leagueId) };
    if (locked!.results.length > 0) return { ok: false, reason: 'round_locked' };
    if (eligible!.results.length === 0) return { ok: false, reason: 'player_not_eligible' };
    return {
      ok: true,
      data: toHistoryRound(
        rowToRound(roundRow),
        graded!.results as LeagueScoreRow[],
        players!.results as LeagueRoundPlayerRow[]
      ),
    };
  }

  /** Rounds newest first with their grades, the averages and the goal, assist and attendance totals; null when the league is not the owner's. One batch. */
  async history(ownerUserId: string, leagueId: string): Promise<LeagueHistory | null> {
    const [owned, rounds, scores, players, averages, stats] = await this.db.batch<
      LeagueRoundRow | LeagueScoreRow | LeagueRoundPlayerRow | PlayerAverageRow | PlayerStatsRow
    >([
      this.rounds.selectOwnerMatch(leagueId, ownerUserId),
      this.rounds.selectRounds(leagueId, ownerUserId),
      this.q.selectLeagueScores(leagueId, ownerUserId),
      this.q.selectLeagueRoundPlayers(leagueId, ownerUserId),
      this.q.selectAverages(leagueId, ownerUserId),
      this.q.selectStats(leagueId, ownerUserId),
    ]);
    if (owned!.results.length === 0) return null;
    const scoreRows = scores!.results as LeagueScoreRow[];
    const playerRows = players!.results as LeagueRoundPlayerRow[];
    return {
      rounds: (rounds!.results as LeagueRoundRow[]).map((row) =>
        toHistoryRound(rowToRound(row), scoreRows, playerRows)
      ),
      averages: (averages!.results as PlayerAverageRow[]).map((row) => ({
        playerId: row.player_id,
        averageTenths: row.average_tenths,
        rounds: row.rounds,
      })),
      stats: (stats!.results as PlayerStatsRow[]).map((row) => ({
        playerId: row.player_id,
        goals: row.goals,
        assists: row.assists,
        goalRounds: row.goal_rounds,
        assistRounds: row.assist_rounds,
        played: row.played,
      })),
    };
  }

  private async missing(
    ownerUserId: string,
    leagueId: string
  ): Promise<'league_not_found' | 'round_not_found'> {
    const owned = await this.rounds.selectOwnerMatch(leagueId, ownerUserId).first();
    return owned ? 'round_not_found' : 'league_not_found';
  }
}
