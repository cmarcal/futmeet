import type { Db } from '@core/framework/d1/index.js';
import { generateGameId, generatePlayerId } from '@futmeet/shared/utils';
import {
  NO_LEAGUE_DETAILS,
  type LeagueDetail,
  type LeagueDetails,
  LeaguePlayerRow,
  LeagueRow,
  LeagueSummary,
  LeagueSummaryRow,
} from '@modules/league/entity/index.js';
import { LeagueQuery, rowToDetail, rowToSummary } from '@modules/league/query/index.js';

export type WriteResult<T> = { ok: true; data: T } | { ok: false; reason: 'player_name_taken' };

/** SQLite names the columns of the `UNIQUE (league_id, name COLLATE NOCASE)` constraint in its error. */
const isPlayerNameViolation = (err: unknown): boolean =>
  err instanceof Error &&
  /UNIQUE constraint failed/i.test(`${err.message} ${String(err.cause ?? '')}`) &&
  /league_players\.name/i.test(`${err.message} ${String(err.cause ?? '')}`);

/** D1 has no interactive transaction: a write is one `db.batch`, atomic. See ADR 20261129-021. */
export class LeagueRepository {
  private readonly q: LeagueQuery;

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date()
  ) {
    this.q = new LeagueQuery(db);
  }

  /**
   * One batch inserts the league and its regular players at positions 0..n-1. A name that repeats an
   * earlier one ignoring case trips the unique index and the whole batch rolls back.
   */
  async create(
    ownerUserId: string,
    name: string,
    playerNames: string[],
    details: LeagueDetails = NO_LEAGUE_DETAILS
  ): Promise<WriteResult<LeagueDetail>> {
    const id = generateGameId();
    const created = this.now().toISOString();
    const players = playerNames.map((playerName, position) => ({
      id: generatePlayerId(),
      name: playerName,
      kind: 'regular' as const,
      position,
    }));
    try {
      await this.db.batch([
        this.q.insertLeague(id, ownerUserId, name, details, created),
        ...players.map((p) => this.q.insertPlayer(p.id, id, p.name, p.position, created)),
      ]);
    } catch (err) {
      if (isPlayerNameViolation(err)) return { ok: false, reason: 'player_name_taken' };
      throw err;
    }
    return { ok: true, data: { id, name, createdAt: created, details, players } };
  }

  async listByOwner(ownerUserId: string): Promise<LeagueSummary[]> {
    const result = await this.q.selectSummariesByOwner(ownerUserId).all<LeagueSummaryRow>();
    return result.results.map(rowToSummary);
  }

  /** The league with its players, or null when it does not exist or belongs to someone else. */
  async findOwned(leagueId: string, ownerUserId: string): Promise<LeagueDetail | null> {
    const [league, players] = await this.db.batch<LeagueRow | LeaguePlayerRow>([
      this.q.selectOwnedLeague(leagueId, ownerUserId),
      this.q.selectOwnedPlayers(leagueId, ownerUserId),
    ]);
    const row = league!.results[0] as LeagueRow | undefined;
    if (!row) return null;
    return rowToDetail(row, players!.results as LeaguePlayerRow[]);
  }
}
