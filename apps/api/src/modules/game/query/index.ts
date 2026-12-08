import { toFlag, type D1PreparedStatement, type Db } from '@core/framework/d1/index.js';
import { PositionedPlayers, type PositionedScope } from '@core/framework/d1/positions.js';
import { detailsColumns, rowToDetails } from '@core/framework/d1/details.js';
import type { Player, PlayerRole, Team, Game } from '@futmeet/shared/types';
import type { GameRow, GamePlayerRow, TeamRow, TeamPlayerRow } from '@modules/game/entity/index.js';

type ServerGameStatus = 'setup' | 'complete';

const GAME_COLUMNS = 'id, room_id, team_count, game_status, created_at';
/** A game with its room's details. A game without a room (room_id NULL) gets NULL details. */
const GAME_WITH_DETAILS = `SELECT g.id, g.room_id, g.team_count, g.game_status, g.created_at, ${detailsColumns('r.')}
   FROM games g LEFT JOIN rooms r ON r.id = g.room_id`;
const PLAYER_COLUMNS = 'id, game_id, name, priority, notes, role, position, created_at';

const scope: PositionedScope = {
  table: 'game_players',
  owner: 'game_id',
  guard: { sql: '1 = 1', binds: () => [] },
};

/** Statement builders. The repository decides which ones run together in one `db.batch`. */
export class GameQuery {
  readonly positions: PositionedPlayers;

  constructor(private readonly db: Db) {
    this.positions = new PositionedPlayers(db, scope);
  }

  insertGame(id: string, roomId: string | null): D1PreparedStatement {
    return this.db
      .prepare(`INSERT INTO games (id, room_id) VALUES (?, ?) RETURNING ${GAME_COLUMNS}`)
      .bind(id, roomId);
  }

  /** Creates the game only while the room exists and has no game; returns no row otherwise. */
  insertGameForRoom(id: string, roomId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO games (id, room_id)
         SELECT ?, ?
         WHERE EXISTS (SELECT 1 FROM rooms WHERE id = ?)
           AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = ?)
         RETURNING ${GAME_COLUMNS}`
      )
      .bind(id, roomId, roomId, roomId);
  }

  selectGame(gameId: string): D1PreparedStatement {
    return this.db.prepare(`${GAME_WITH_DETAILS} WHERE g.id = ?`).bind(gameId);
  }

  selectGameByRoom(roomId: string): D1PreparedStatement {
    return this.db.prepare(`SELECT ${GAME_COLUMNS} FROM games WHERE room_id = ?`).bind(roomId);
  }

  selectRoomDetails(roomId: string): D1PreparedStatement {
    return this.db.prepare(`SELECT ${detailsColumns()} FROM rooms WHERE id = ?`).bind(roomId);
  }

  selectRoomExists(roomId: string): D1PreparedStatement {
    return this.db.prepare('SELECT 1 AS found FROM rooms WHERE id = ?').bind(roomId);
  }

  selectPlayersByGame(gameId: string): D1PreparedStatement {
    return this.db
      .prepare(`SELECT ${PLAYER_COLUMNS} FROM game_players WHERE game_id = ? ORDER BY position`)
      .bind(gameId);
  }

  /** The ratings of a game's rated players. Used only by the sort; no response carries them. */
  selectRatings(gameId: string): D1PreparedStatement {
    return this.db
      .prepare(
        'SELECT id, rating_tenths FROM game_players WHERE game_id = ? AND rating_tenths IS NOT NULL'
      )
      .bind(gameId);
  }

  selectTeams(gameId: string): D1PreparedStatement {
    return this.db
      .prepare('SELECT id, game_id, name, position FROM teams WHERE game_id = ? ORDER BY position')
      .bind(gameId);
  }

  selectTeamPlayers(gameId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT tp.team_id, tp.game_player_id FROM team_players tp
         JOIN teams t ON t.id = tp.team_id WHERE t.game_id = ?`
      )
      .bind(gameId);
  }

  /**
   * Copies a room player into the new game, but only if that game row exists (the room guard passed).
   * The rating comes from the room player `roomPlayerId` in SQL, so it never passes through the `Player` type.
   */
  insertPlayerIfGameExists(
    id: string,
    gameId: string,
    player: Pick<Player, 'name' | 'priority' | 'notes' | 'role'>,
    position: number,
    roomPlayerId: string | null = null
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO game_players (id, game_id, name, priority, notes, role, position, rating_tenths)
         SELECT ?, ?, ?, ?, ?, ?, ?, (SELECT rating_tenths FROM room_players WHERE id = ?)
         WHERE EXISTS (SELECT 1 FROM games WHERE id = ?)`
      )
      .bind(
        id,
        gameId,
        player.name,
        toFlag(player.priority),
        player.notes ?? null,
        player.role ?? null,
        position,
        roomPlayerId,
        gameId
      );
  }

  /** The next position is computed where the row is written, so concurrent adds cannot share one. */
  insertPlayerAtEnd(
    id: string,
    gameId: string,
    name: string,
    notes: string | null,
    role: PlayerRole | null
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO game_players (id, game_id, name, priority, notes, role, position)
         SELECT ?, ?, ?, 0, ?, ?,
                (SELECT COALESCE(MAX(position), -1) + 1 FROM game_players WHERE game_id = ?)
         RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(id, gameId, name, notes, role, gameId);
  }

  updatePlayerPriority(gameId: string, playerId: string, priority: boolean): D1PreparedStatement {
    return this.db
      .prepare(
        `UPDATE game_players SET priority = ? WHERE id = ? AND game_id = ? RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(toFlag(priority), playerId, gameId);
  }

  updatePlayerRole(gameId: string, playerId: string, role: PlayerRole | null): D1PreparedStatement {
    return this.db
      .prepare(
        `UPDATE game_players SET role = ? WHERE id = ? AND game_id = ? RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(role, playerId, gameId);
  }

  updateTeamCount(gameId: string, teamCount: number): D1PreparedStatement {
    return this.db
      .prepare(`UPDATE games SET team_count = ? WHERE id = ? RETURNING ${GAME_COLUMNS}`)
      .bind(teamCount, gameId);
  }

  updateGameStatus(gameId: string, status: ServerGameStatus): D1PreparedStatement {
    return this.db.prepare('UPDATE games SET game_status = ? WHERE id = ?').bind(status, gameId);
  }

  deleteTeamsByGame(gameId: string): D1PreparedStatement {
    return this.db.prepare('DELETE FROM teams WHERE game_id = ?').bind(gameId);
  }

  insertTeam(id: string, gameId: string, name: string, position: number): D1PreparedStatement {
    return this.db
      .prepare('INSERT INTO teams (id, game_id, name, position) VALUES (?, ?, ?, ?)')
      .bind(id, gameId, name, position);
  }

  insertTeamPlayer(teamId: string, gamePlayerId: string): D1PreparedStatement {
    return this.db
      .prepare('INSERT INTO team_players (team_id, game_player_id) VALUES (?, ?)')
      .bind(teamId, gamePlayerId);
  }
}

export const rowToPlayer = (row: GamePlayerRow): Player => ({
  id: row.id,
  name: row.name,
  priority: row.priority === 1,
  notes: row.notes ?? undefined,
  role: (row.role as PlayerRole | null) ?? undefined,
  timestamp: new Date(row.created_at),
});

export const rowToGame = (row: GameRow, players: Player[], teams: Team[]): Game => ({
  id: row.id,
  roomId: row.room_id,
  players,
  teamCount: row.team_count,
  gameStatus: row.game_status,
  teams,
  createdAt: new Date(row.created_at),
  details: rowToDetails(row),
});

/** Joins the team rows and the team_players rows to the game's players, as `selectTeamsWithPlayers` did. */
export const rowsToTeams = (
  teamRows: TeamRow[],
  junctionRows: TeamPlayerRow[],
  players: Player[]
): Team[] => {
  const playerMap = new Map(players.map((p) => [p.id, p]));
  return teamRows.map((teamRow) => ({
    id: teamRow.id,
    name: teamRow.name,
    players: junctionRows
      .filter((jr) => jr.team_id === teamRow.id)
      .map((jr) => playerMap.get(jr.game_player_id)!)
      .filter(Boolean),
  }));
};
