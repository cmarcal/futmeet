import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';
import type {
  LeagueDetail,
  LeagueDetails,
  LeaguePlayer,
  LeaguePlayerRow,
  LeagueRow,
  LeagueSummary,
  LeagueSummaryRow,
} from '@modules/league/entity/index.js';

export const rowToPlayer = (row: LeaguePlayerRow): LeaguePlayer => ({
  id: row.id,
  name: row.name,
  kind: row.kind,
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
        `SELECT p.id, p.league_id, p.name, p.kind, p.position, p.created_at
         FROM league_players p
         JOIN leagues l ON l.id = p.league_id
         WHERE p.league_id = ? AND l.owner_user_id = ?
         ORDER BY p.position`
      )
      .bind(leagueId, ownerUserId);
  }
}
