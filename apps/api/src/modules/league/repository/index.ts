import { isUniqueViolation, type D1PreparedStatement, type Db } from '@core/framework/d1/index.js';
import type { PlayerRole } from '@futmeet/shared/types';
import { generateGameId, generatePlayerId } from '@futmeet/shared/utils';
import {
  NO_LEAGUE_DETAILS,
  type LeagueDetail,
  type LeagueDetails,
  LeaguePatch,
  LeaguePlayerKind,
  LeaguePlayerPatch,
  LeaguePlayerRow,
  LeagueRow,
  LeagueSummary,
  LeagueSummaryRow,
} from '@modules/league/entity/index.js';
import { LeagueQuery, rowToDetail, rowToSummary } from '@modules/league/query/index.js';

type CreateReason = 'player_name_taken';
type WriteReason =
  CreateReason | 'league_not_found' | 'league_full' | 'player_not_found' | 'invalid_position';

export type WriteResult<T> = { ok: true; data: T } | { ok: false; reason: CreateReason };
/** Writes that target an existing league can fail for more reasons than the create. */
export type LeagueWriteResult<T> = { ok: true; data: T } | { ok: false; reason: WriteReason };

/** Two requests can pick the same next position; the unique index rejects one and it tries again. */
const ADD_PLAYER_ATTEMPTS = 3;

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
      role: null,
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

  /** Changes the name and/or the details. League not found covers a league that is someone else's. */
  async update(
    ownerUserId: string,
    leagueId: string,
    patch: LeaguePatch
  ): Promise<LeagueWriteResult<LeagueDetail>> {
    const [league, players] = await this.db.batch<LeagueRow | LeaguePlayerRow>([
      this.q.updateLeague(leagueId, ownerUserId, patch),
      this.q.selectOwnedPlayers(leagueId, ownerUserId),
    ]);
    const row = league!.results[0] as LeagueRow | undefined;
    if (!row) return { ok: false, reason: 'league_not_found' };
    return { ok: true, data: rowToDetail(row, players!.results as LeaguePlayerRow[]) };
  }

  /**
   * Appends a player at the next position in one guarded statement. Rejected when the league is not the
   * owner's, is full, or already has the name ignoring case.
   */
  async addPlayer(
    ownerUserId: string,
    leagueId: string,
    name: string,
    kind: LeaguePlayerKind,
    role: PlayerRole | null
  ): Promise<LeagueWriteResult<LeagueDetail>> {
    for (let attempt = 1; ; attempt++) {
      try {
        const row = await this.q
          .insertPlayerAtEnd(
            generatePlayerId(),
            leagueId,
            ownerUserId,
            name,
            kind,
            role,
            this.now().toISOString()
          )
          .first<LeaguePlayerRow>();
        if (row) return this.reload(ownerUserId, leagueId);
        const league = await this.q.selectOwnedLeague(leagueId, ownerUserId).first<LeagueRow>();
        return { ok: false, reason: league ? 'league_full' : 'league_not_found' };
      } catch (err) {
        if (isPlayerNameViolation(err)) return { ok: false, reason: 'player_name_taken' };
        if (!isUniqueViolation(err) || attempt >= ADD_PLAYER_ATTEMPTS) throw err;
      }
    }
  }

  /**
   * Changes the fields present in the patch. A position change renumbers the others in the same batch.
   * A position past the last one is rejected as invalid.
   */
  async updatePlayer(
    ownerUserId: string,
    leagueId: string,
    playerId: string,
    patch: LeaguePlayerPatch
  ): Promise<LeagueWriteResult<LeagueDetail>> {
    const hasFields =
      patch.name !== undefined || patch.kind !== undefined || patch.role !== undefined;
    const statements: D1PreparedStatement[] = [];
    if (patch.position !== undefined) {
      statements.push(...this.q.moveStatements(leagueId, ownerUserId, playerId, patch.position));
    }
    const fieldsAt = statements.length;
    if (hasFields) {
      statements.push(this.q.updatePlayerFields(leagueId, ownerUserId, playerId, patch));
    }
    let results;
    try {
      results = await this.db.batch(statements);
    } catch (err) {
      if (isPlayerNameViolation(err)) return { ok: false, reason: 'player_name_taken' };
      throw err;
    }
    const moved = patch.position === undefined || results[0]!.meta.changes > 0;
    const written = !hasFields || results[fieldsAt]!.results.length > 0;
    if (moved && written) return this.reload(ownerUserId, leagueId);
    return {
      ok: false,
      reason: (await this.missing(ownerUserId, leagueId, playerId)) ?? 'invalid_position',
    };
  }

  /** Deletes the league with everything under it, in one guarded statement. Another owner's league is not found. */
  async delete(ownerUserId: string, leagueId: string): Promise<LeagueWriteResult<void>> {
    const row = await this.q.deleteLeague(leagueId, ownerUserId).first();
    if (!row) return { ok: false, reason: 'league_not_found' };
    return { ok: true, data: undefined };
  }

  /** Deletes a player and closes the gap in the positions, in one batch. */
  async removePlayer(
    ownerUserId: string,
    leagueId: string,
    playerId: string
  ): Promise<LeagueWriteResult<void>> {
    const results = await this.db.batch(this.q.removeStatements(leagueId, ownerUserId, playerId));
    if (results[1]!.results.length > 0) return { ok: true, data: undefined };
    return {
      ok: false,
      reason: (await this.missing(ownerUserId, leagueId, playerId)) ?? 'player_not_found',
    };
  }

  private async reload(
    ownerUserId: string,
    leagueId: string
  ): Promise<LeagueWriteResult<LeagueDetail>> {
    const league = await this.findOwned(leagueId, ownerUserId);
    return league ? { ok: true, data: league } : { ok: false, reason: 'league_not_found' };
  }

  /** Which target a rejected write is missing, or null when both exist. Only runs after a rejected write. */
  private async missing(
    ownerUserId: string,
    leagueId: string,
    playerId: string
  ): Promise<'league_not_found' | 'player_not_found' | null> {
    const [league, player] = await this.db.batch([
      this.q.selectOwnedLeague(leagueId, ownerUserId),
      this.q.selectOwnedPlayerExists(leagueId, ownerUserId, playerId),
    ]);
    if (league!.results.length === 0) return 'league_not_found';
    if (player!.results.length === 0) return 'player_not_found';
    return null;
  }
}
