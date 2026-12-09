import type { Db } from '@core/framework/d1/index.js';
import { generateGameId } from '@futmeet/shared/utils';
import type {
  LeagueRound,
  LeagueRoundRow,
  LeagueRow,
  PlayerAverageRow,
  RosterPlayerRow,
  RoundRoster,
} from '@modules/league/entity/index.js';
import { LeagueQuery } from '@modules/league/query/index.js';
import { LeagueRoundQuery, rowToRound } from '@modules/league/query/rounds.js';
import { LeagueScoreQuery } from '@modules/league/query/scores.js';

interface RoundLink {
  leaguePlayerId: string;
  roomPlayerId: string;
}

type RoundWriteResult =
  { ok: true; data: LeagueRound } | { ok: false; reason: 'round_number_taken' };

/** SQLite names the columns of `UNIQUE (league_id, round_number)` in its error. */
const isRoundNumberViolation = (err: unknown): boolean => {
  const text = err instanceof Error ? `${err.message} ${String(err.cause ?? '')}` : '';
  return /UNIQUE constraint failed/i.test(text) && /league_rounds\.round_number/i.test(text);
};

/** D1 has no interactive transaction: recording a round is one `db.batch`, atomic. See ADR 20261129-021. */
export class LeagueRoundRepository {
  private readonly q: LeagueRoundQuery;
  private readonly leagues: LeagueQuery;
  private readonly scores: LeagueScoreQuery;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date()
  ) {
    this.q = new LeagueRoundQuery(db);
    this.leagues = new LeagueQuery(db);
    this.scores = new LeagueScoreQuery(db);
  }

  /**
   * The league details and the players a round copies, or null when the league is not the owner's. With
   * `withAverages` the averages of the regular players come from the same batch, using the SQL of the
   * history route; without it the batch is what it always was.
   */
  async findRoster(
    leagueId: string,
    ownerUserId: string,
    rotatingIds: string[],
    withAverages = false
  ): Promise<RoundRoster | null> {
    const [league, players, averages] = await this.db.batch<
      LeagueRow | RosterPlayerRow | PlayerAverageRow
    >([
      this.leagues.selectOwnedLeague(leagueId, ownerUserId),
      this.q.selectRoster(leagueId, ownerUserId, rotatingIds),
      ...(withAverages ? [this.scores.selectAverages(leagueId, ownerUserId)] : []),
    ]);
    const row = league!.results[0] as LeagueRow | undefined;
    if (!row) return null;
    return {
      details: {
        placeName: row.place_name,
        mapUrl: row.map_url,
        playTime: row.play_time,
        costPerPlayerCents: row.cost_per_player_cents,
        maxPlayers: row.max_players,
      },
      players: players!.results as RosterPlayerRow[],
      averages: new Map(
        ((averages?.results ?? []) as PlayerAverageRow[]).map((r) => [
          r.player_id,
          r.average_tenths,
        ])
      ),
    };
  }

  /** One batch: the round with the next number, then one link per player. A taken number rolls it all back. */
  async record(leagueId: string, roomId: string, links: RoundLink[]): Promise<RoundWriteResult> {
    const id = generateGameId();
    try {
      const results = await this.db.batch<LeagueRoundRow>([
        this.q.insertRound(id, leagueId, roomId, this.now().toISOString()),
        ...links.map((l) => this.q.insertRoundPlayer(id, l.leaguePlayerId, l.roomPlayerId)),
      ]);
      return { ok: true, data: rowToRound(results[0]!.results[0]!) };
    } catch (err) {
      if (isRoundNumberViolation(err)) return { ok: false, reason: 'round_number_taken' };
      throw err;
    }
  }

  /** The id of the owner's league that opened the room, or null when there is none. */
  async findLeagueOfRoom(roomId: string, ownerUserId: string): Promise<string | null> {
    const row = await this.q.selectLeagueOfRoom(roomId, ownerUserId).first<{ league_id: string }>();
    return row?.league_id ?? null;
  }

  /** The rounds of the owner's league, newest first, or null when the league is not the owner's. */
  async listOwned(leagueId: string, ownerUserId: string): Promise<LeagueRound[] | null> {
    const [owned, rounds] = await this.db.batch<LeagueRoundRow>([
      this.q.selectOwnerMatch(leagueId, ownerUserId),
      this.q.selectRounds(leagueId, ownerUserId),
    ]);
    if (owned!.results.length === 0) return null;
    return rounds!.results.map(rowToRound);
  }
}
