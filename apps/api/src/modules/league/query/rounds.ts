import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';
import type { LeagueRound, LeagueRoundRow } from '@modules/league/entity/index.js';

export const rowToRound = (row: LeagueRoundRow): LeagueRound => ({
  id: row.id,
  number: row.round_number,
  roomId: row.room_id,
  createdAt: row.created_at,
});

/** Statement builders for rounds. Reads take the owner, so a league that is not yours returns no rows. */
export class LeagueRoundQuery {
  constructor(private readonly db: Db) {}

  /**
   * The regular players plus the rotating ones in `rotatingIds`, in roster order, only when the league
   * belongs to the owner.
   */
  selectRoster(leagueId: string, ownerUserId: string, rotatingIds: string[]): D1PreparedStatement {
    const marks = rotatingIds.map(() => '?').join(', ');
    const chosen = rotatingIds.length > 0 ? `OR (p.kind = 'rotating' AND p.id IN (${marks}))` : '';
    return this.db
      .prepare(
        `SELECT p.id, p.name, p.kind, p.role
         FROM league_players p
         JOIN leagues l ON l.id = p.league_id
         WHERE p.league_id = ? AND l.owner_user_id = ? AND (p.kind = 'regular' ${chosen})
         ORDER BY p.position`
      )
      .bind(leagueId, ownerUserId, ...rotatingIds);
  }

  /**
   * Inserts the round with the next number, computed where the row is written. The unique index on
   * (league_id, round_number) rejects a second round that read the same maximum.
   */
  insertRound(id: string, leagueId: string, roomId: string, now: string): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO league_rounds (id, league_id, room_id, round_number, created_at)
         SELECT ?, ?, ?, (SELECT COALESCE(MAX(round_number), 0) + 1 FROM league_rounds WHERE league_id = ?), ?
         RETURNING id, round_number, room_id, created_at`
      )
      .bind(id, leagueId, roomId, leagueId, now);
  }

  insertRoundPlayer(
    roundId: string,
    leaguePlayerId: string,
    roomPlayerId: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO league_round_players (round_id, league_player_id, room_player_id) VALUES (?, ?, ?)`
      )
      .bind(roundId, leaguePlayerId, roomPlayerId);
  }

  selectOwnerMatch(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare('SELECT 1 AS found FROM leagues WHERE id = ? AND owner_user_id = ?')
      .bind(leagueId, ownerUserId);
  }

  /** The league of the round that opened the room, only when it belongs to the owner. */
  selectLeagueOfRoom(roomId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT r.league_id
         FROM league_rounds r
         JOIN leagues l ON l.id = r.league_id
         WHERE r.room_id = ? AND l.owner_user_id = ?`
      )
      .bind(roomId, ownerUserId);
  }

  selectRounds(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT r.id, r.round_number, r.room_id, r.created_at
         FROM league_rounds r
         JOIN leagues l ON l.id = r.league_id
         WHERE r.league_id = ? AND l.owner_user_id = ?
         ORDER BY r.round_number DESC`
      )
      .bind(leagueId, ownerUserId);
  }
}
