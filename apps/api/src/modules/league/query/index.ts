import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';
import type { PlayerRole } from '@futmeet/shared/types';
import {
  MAX_LEAGUE_ROSTER,
  type LeagueDetail,
  type LeaguePatch,
  type LeaguePlayerKind,
  type LeaguePlayerPatch,
  LeagueDetails,
  LeaguePlayer,
  LeaguePlayerRow,
  LeagueRow,
  LeagueSummary,
  LeagueSummaryRow,
} from '@modules/league/entity/index.js';

const PLAYER_COLUMNS = 'id, league_id, name, kind, role, position, created_at';
const LEAGUE_COLUMNS =
  'id, owner_user_id, name, place_name, map_url, play_time, cost_per_player_cents, max_players, created_at';

/** The write only applies while the league belongs to the caller. Binds: league id, owner user id. */
const OWNED_LEAGUE = 'EXISTS (SELECT 1 FROM leagues WHERE id = ? AND owner_user_id = ?)';

/**
 * Rows being renumbered wait on position + PARK_OFFSET, so the unique (league_id, position) index never sees
 * a clash and the `position >= 0` check holds. Above any position a league can have.
 */
const PARK_OFFSET = 1000;

const DETAIL_COLUMNS: [keyof LeagueDetails, string][] = [
  ['placeName', 'place_name'],
  ['mapUrl', 'map_url'],
  ['playTime', 'play_time'],
  ['costPerPlayerCents', 'cost_per_player_cents'],
  ['maxPlayers', 'max_players'],
];

export const rowToPlayer = (row: LeaguePlayerRow): LeaguePlayer => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
  role: row.role,
  position: row.position,
});

export const rowToDetail = (row: LeagueRow, players: LeaguePlayerRow[]): LeagueDetail => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  details: {
    placeName: row.place_name,
    mapUrl: row.map_url,
    playTime: row.play_time,
    costPerPlayerCents: row.cost_per_player_cents,
    maxPlayers: row.max_players,
  },
  players: players.map(rowToPlayer),
});

export const rowToSummary = (row: LeagueSummaryRow): LeagueSummary => ({
  id: row.id,
  name: row.name,
  placeName: row.place_name,
  createdAt: row.created_at,
  playerCount: row.player_count,
});

/** Statement builders for leagues. Reads take the owner, so a league that is not yours returns no rows. */
export class LeagueQuery {
  constructor(private readonly db: Db) {}

  insertLeague(
    id: string,
    ownerUserId: string,
    name: string,
    details: LeagueDetails,
    now: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO leagues
           (id, owner_user_id, name, place_name, map_url, play_time, cost_per_player_cents, max_players, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        ownerUserId,
        name,
        details.placeName,
        details.mapUrl,
        details.playTime,
        details.costPerPlayerCents,
        details.maxPlayers,
        now
      );
  }

  insertPlayer(
    id: string,
    leagueId: string,
    name: string,
    position: number,
    now: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO league_players (id, league_id, name, kind, position, created_at)
         VALUES (?, ?, ?, 'regular', ?, ?)`
      )
      .bind(id, leagueId, name, position, now);
  }

  selectSummariesByOwner(ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT l.id, l.name, l.place_name, l.created_at,
                (SELECT COUNT(*) FROM league_players p WHERE p.league_id = l.id) AS player_count
         FROM leagues l
         WHERE l.owner_user_id = ?
         ORDER BY l.created_at DESC, l.id DESC`
      )
      .bind(ownerUserId);
  }

  selectOwnedLeague(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT id, owner_user_id, name, place_name, map_url, play_time, cost_per_player_cents, max_players, created_at
         FROM leagues WHERE id = ? AND owner_user_id = ?`
      )
      .bind(leagueId, ownerUserId);
  }

  selectOwnedPlayers(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT p.id, p.league_id, p.name, p.kind, p.role, p.position, p.created_at
         FROM league_players p
         JOIN leagues l ON l.id = p.league_id
         WHERE p.league_id = ? AND l.owner_user_id = ?
         ORDER BY p.position`
      )
      .bind(leagueId, ownerUserId);
  }

  /**
   * One statement: the next position and the roster cap are computed where the row is written. Returns no
   * row when the league is not the owner's or already holds MAX_LEAGUE_ROSTER players.
   */
  insertPlayerAtEnd(
    id: string,
    leagueId: string,
    ownerUserId: string,
    name: string,
    kind: LeaguePlayerKind,
    role: PlayerRole | null,
    now: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO league_players (id, league_id, name, kind, role, position, created_at)
         SELECT ?, ?, ?, ?, ?,
                (SELECT COALESCE(MAX(position), -1) + 1 FROM league_players WHERE league_id = ?), ?
         WHERE ${OWNED_LEAGUE}
           AND (SELECT COUNT(*) FROM league_players WHERE league_id = ?) < ?
         RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(
        id,
        leagueId,
        name,
        kind,
        role,
        leagueId,
        now,
        leagueId,
        ownerUserId,
        leagueId,
        MAX_LEAGUE_ROSTER
      );
  }

  /** Changes only the keys present in the patch. Returns the league row, or no row when it is not the owner's. */
  updateLeague(leagueId: string, ownerUserId: string, patch: LeaguePatch): D1PreparedStatement {
    const sets: string[] = [];
    const binds: unknown[] = [];
    if (patch.name !== undefined) {
      sets.push('name = ?');
      binds.push(patch.name);
    }
    for (const [key, column] of DETAIL_COLUMNS) {
      const value = patch.details?.[key];
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      binds.push(value);
    }
    return this.db
      .prepare(
        `UPDATE leagues SET ${sets.join(', ')}
         WHERE id = ? AND owner_user_id = ?
         RETURNING ${LEAGUE_COLUMNS}`
      )
      .bind(...binds, leagueId, ownerUserId);
  }

  /** Deletes the owner's league; the players, rounds and grades go with it by cascade. Returns the id, or no row. */
  deleteLeague(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare('DELETE FROM leagues WHERE id = ? AND owner_user_id = ? RETURNING id')
      .bind(leagueId, ownerUserId);
  }

  /**
   * Changes name, kind and role when present (the column names are fixed here, the values are bound).
   * With a position in the patch it also requires that index to exist, so it fails together with the move.
   * Returns no row when the player is not in the owner's league.
   */
  updatePlayerFields(
    leagueId: string,
    ownerUserId: string,
    playerId: string,
    patch: LeaguePlayerPatch
  ): D1PreparedStatement {
    const sets: string[] = [];
    const binds: unknown[] = [];
    if (patch.name !== undefined) {
      sets.push('name = ?');
      binds.push(patch.name);
    }
    if (patch.kind !== undefined) {
      sets.push('kind = ?');
      binds.push(patch.kind);
    }
    if (patch.role !== undefined) {
      sets.push('role = ?');
      binds.push(patch.role);
    }
    const inRange =
      patch.position === undefined
        ? ''
        : ' AND (SELECT COUNT(*) FROM league_players WHERE league_id = ?) > ?';
    const where = `id = ? AND league_id = ? AND ${OWNED_LEAGUE}${inRange}`;
    const whereBinds =
      patch.position === undefined
        ? [playerId, leagueId, leagueId, ownerUserId]
        : [playerId, leagueId, leagueId, ownerUserId, leagueId, patch.position];
    return this.db
      .prepare(
        `UPDATE league_players SET ${sets.join(', ')} WHERE ${where} RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(...binds, ...whereBinds);
  }

  /**
   * Statements that move a player to index `to`. The first parks the rows between the player's current
   * position and `to` above PARK_OFFSET (the unique index forbids a plain shift, and a position cannot be
   * negative), the others write the final positions. `meta.changes` of the first is 0 when the league is not the owner's, the player is not
   * in it or `to` is past the last position.
   */
  moveStatements(
    leagueId: string,
    ownerUserId: string,
    playerId: string,
    to: number
  ): D1PreparedStatement[] {
    const current = '(SELECT position FROM league_players WHERE id = ? AND league_id = ?)';
    return [
      this.db
        .prepare(
          `UPDATE league_players SET position = position + ${PARK_OFFSET}
           WHERE league_id = ? AND ${OWNED_LEAGUE}
             AND position BETWEEN MIN(${current}, ?) AND MAX(${current}, ?)
             AND (SELECT COUNT(*) FROM league_players WHERE league_id = ?) > ?`
        )
        .bind(
          leagueId,
          leagueId,
          ownerUserId,
          playerId,
          leagueId,
          to,
          playerId,
          leagueId,
          to,
          leagueId,
          to
        ),
      // The player is parked on p + PARK_OFFSET for its old position p: below `to` the others move up one, above it down.
      this.db
        .prepare(
          `UPDATE league_players
           SET position = position - ${PARK_OFFSET}
                          + (CASE WHEN (SELECT position - ${PARK_OFFSET} FROM league_players WHERE id = ?) < ? THEN -1 ELSE 1 END)
           WHERE league_id = ? AND position >= ${PARK_OFFSET} AND id != ?`
        )
        .bind(playerId, to, leagueId, playerId),
      this.db
        .prepare(
          `UPDATE league_players SET position = ? WHERE id = ? AND league_id = ? AND position >= ${PARK_OFFSET}`
        )
        .bind(to, playerId, leagueId),
    ];
  }

  /** Statements that delete a player and close the gap; the DELETE is at index 1 and returns the removed row. */
  removeStatements(leagueId: string, ownerUserId: string, playerId: string): D1PreparedStatement[] {
    return [
      this.db
        .prepare(
          `UPDATE league_players SET position = position + ${PARK_OFFSET}
           WHERE league_id = ? AND ${OWNED_LEAGUE}
             AND position > (SELECT position FROM league_players WHERE id = ? AND league_id = ?)`
        )
        .bind(leagueId, leagueId, ownerUserId, playerId, leagueId),
      this.db
        .prepare(
          `DELETE FROM league_players WHERE id = ? AND league_id = ? AND ${OWNED_LEAGUE} RETURNING position`
        )
        .bind(playerId, leagueId, leagueId, ownerUserId),
      // A parked row sits on p + PARK_OFFSET; its final position is p - 1.
      this.db
        .prepare(
          `UPDATE league_players SET position = position - ${PARK_OFFSET} - 1 WHERE league_id = ? AND position >= ${PARK_OFFSET}`
        )
        .bind(leagueId),
    ];
  }

  selectOwnedPlayerExists(
    leagueId: string,
    ownerUserId: string,
    playerId: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT 1 AS found FROM league_players WHERE id = ? AND league_id = ? AND ${OWNED_LEAGUE}`
      )
      .bind(playerId, leagueId, leagueId, ownerUserId);
  }
}
