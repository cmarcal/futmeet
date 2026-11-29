import { stmt, type Db, type Statement } from '@core/framework/d1/index.js';
import { GAME_PLAYERS, removeStatements, reorderStatements } from '@core/framework/d1/positions.js';
import type { Player, Team, Game } from '@futmeet/shared/types';
import type { GameRow, GamePlayerRow, TeamRow, TeamPlayerRow } from '@modules/game/entity/index.js';

type ServerGameStatus = 'setup' | 'complete';

const GAME_COLUMNS = 'id, room_id, team_count, game_status, created_at';
const PLAYER_COLUMNS = 'id, game_id, name, priority, notes, position, created_at';

export interface NewGamePlayer {
  id: string;
  name: string;
  priority: boolean;
  notes: string | null;
}

export interface CreateFromRoomOutcome {
  roomExists: boolean;
  started: boolean;
  /** The inserted game without players, or null when the room is missing or already has a game. */
  game: Game | null;
}

export interface SortedTeam {
  id: string;
  name: string;
  playerIds: string[];
}

/**
 * Identifies the state a sort was computed from: team count plus the players in order with their priority.
 * `sortSnapshotSql` computes the same string inside the database.
 */
export const sortSnapshot = (
  teamCount: number,
  players: Pick<Player, 'id' | 'priority'>[]
): string => `${teamCount}|${players.map((p) => `${p.id}:${p.priority ? 1 : 0}`).join(',')}`;

// `?1` is the game id, `?2` the snapshot. group_concat over an ordered subquery keeps the order: SQLite does
// not flatten a subquery with ORDER BY into an aggregate parent.
const sortSnapshotSql = `(SELECT team_count FROM games WHERE id = ?1) || '|' || COALESCE((
  SELECT group_concat(id || ':' || priority, ',')
  FROM (SELECT id, priority FROM game_players WHERE game_id = ?1 ORDER BY position)
), '') = ?2`;

export class GameQuery {
  constructor(private readonly db: Db) {}

  async insertGame(id: string, roomId: string | null): Promise<Game> {
    const row = await this.db.first<GameRow>(
      stmt(`INSERT INTO games (id, room_id) VALUES (?1, ?2) RETURNING ${GAME_COLUMNS}`, id, roomId)
    );
    return rowToGame(row!, [], []);
  }

  /** Game, players, teams and team membership from one batch, so they are one consistent snapshot. */
  async findById(gameId: string): Promise<Game | null> {
    const results = await this.db.batch(gameStatements(gameId));
    return assembleGame(results.map((result) => result.results));
  }

  async selectPlayersByGame(gameId: string): Promise<Player[]> {
    const rows = await this.db.all<GamePlayerRow>(playersStatement(gameId));
    return rows.map(rowToPlayer);
  }

  /**
   * Starts a game from a room: guard, game row and one row per player in a single batch. The players go
   * in as one JSON parameter and `json_each` expands them, so the statement count and the 100 bound
   * parameter limit do not depend on how many players there are. `players` keep their input order as
   * positions 0..n-1.
   */
  async createFromRoom(
    gameId: string,
    roomId: string,
    players: NewGamePlayer[]
  ): Promise<CreateFromRoomOutcome> {
    const payload = JSON.stringify(players.map((p) => ({ ...p, priority: p.priority ? 1 : 0 })));
    const [state, inserted] = await this.db.batch<
      { room_exists: number; started: number } | GameRow
    >([
      stmt(
        `SELECT EXISTS (SELECT 1 FROM rooms WHERE id = ?1) AS room_exists,
                EXISTS (SELECT 1 FROM games WHERE room_id = ?1) AS started`,
        roomId
      ),
      stmt(
        `INSERT INTO games (id, room_id)
         SELECT ?1, r.id FROM rooms r
         WHERE r.id = ?2 AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = r.id)
         RETURNING ${GAME_COLUMNS}`,
        gameId,
        roomId
      ),
      stmt(
        `INSERT INTO game_players (id, game_id, name, priority, notes, position)
         SELECT json_extract(j.value, '$.id'), ?1, json_extract(j.value, '$.name'),
                json_extract(j.value, '$.priority'), json_extract(j.value, '$.notes'),
                CAST(j.key AS INTEGER)
         FROM json_each(?3) j
         WHERE EXISTS (SELECT 1 FROM games WHERE id = ?1 AND room_id = ?2)`,
        gameId,
        roomId,
        payload
      ),
    ]);
    const seen = state!.results[0] as { room_exists: number; started: number } | undefined;
    const row = inserted!.results[0] as GameRow | undefined;
    return {
      roomExists: seen?.room_exists === 1,
      started: seen?.started === 1,
      game: row ? rowToGame(row, [], []) : null,
    };
  }

  /** Appends a player at the next position in one statement. Null when the game does not exist. */
  async insertPlayer(
    id: string,
    gameId: string,
    name: string,
    notes: string | null
  ): Promise<Player | null> {
    const row = await this.db.first<GamePlayerRow>(
      stmt(
        `INSERT INTO game_players (id, game_id, name, priority, notes, position)
         SELECT ?1, g.id, ?3, 0, ?4,
                COALESCE((SELECT MAX(position) FROM game_players WHERE game_id = g.id), -1) + 1
         FROM games g WHERE g.id = ?2
         RETURNING ${PLAYER_COLUMNS}`,
        id,
        gameId,
        name,
        notes
      )
    );
    return row ? rowToPlayer(row) : null;
  }

  /** Deletes the player and closes the gap in one batch. False when the player was not in the game. */
  async deletePlayer(gameId: string, playerId: string): Promise<boolean> {
    const results = await this.db.batch(removeStatements(GAME_PLAYERS, gameId, playerId));
    return results[1]!.results.length > 0;
  }

  async updatePlayerPriority(
    gameId: string,
    playerId: string,
    priority: boolean
  ): Promise<Player | null> {
    const row = await this.db.first<GamePlayerRow>(
      stmt(
        `UPDATE game_players SET priority = ?3 WHERE id = ?2 AND game_id = ?1 RETURNING ${PLAYER_COLUMNS}`,
        gameId,
        playerId,
        priority ? 1 : 0
      )
    );
    return row ? rowToPlayer(row) : null;
  }

  /** Moves the player at `fromIndex` to `toIndex`. False when an index is outside the list. */
  async reorderPlayers(gameId: string, fromIndex: number, toIndex: number): Promise<boolean> {
    const [count] = await this.db.batch<{ player_count: number }>([
      stmt('SELECT COUNT(*) AS player_count FROM game_players WHERE game_id = ?1', gameId),
      ...reorderStatements(GAME_PLAYERS, gameId, fromIndex, toIndex),
    ]);
    const total = count!.results[0]?.player_count ?? 0;
    return Math.min(fromIndex, toIndex) >= 0 && Math.max(fromIndex, toIndex) < total;
  }

  /** Updates the team count and returns the game as it is afterwards, or null when it does not exist. */
  async updateTeamCount(gameId: string, teamCount: number): Promise<Game | null> {
    const [updated, ...rest] = await this.db.batch([
      stmt(
        `UPDATE games SET team_count = ?2 WHERE id = ?1 RETURNING ${GAME_COLUMNS}`,
        gameId,
        teamCount
      ),
      ...gameStatements(gameId).slice(1),
    ]);
    const row = updated!.results[0] as GameRow | undefined;
    if (!row) return null;
    return assembleGame([[row], ...rest.map((result) => result.results)]);
  }

  /**
   * Replaces the teams of a game and marks it complete, atomically, but only if the game still has the
   * players and team count `snapshot` was taken from (see `sortSnapshot`). Every statement carries that
   * condition, so a stale sort changes nothing. Returns whether it was applied.
   */
  async replaceTeams(gameId: string, snapshot: string, teams: SortedTeam[]): Promise<boolean> {
    const guard = sortSnapshotSql;
    const statements: Statement[] = [
      stmt(
        `UPDATE games SET game_status = 'complete' WHERE id = ?1 AND ${guard} RETURNING id`,
        gameId,
        snapshot
      ),
      stmt(`DELETE FROM teams WHERE game_id = ?1 AND ${guard}`, gameId, snapshot),
    ];
    teams.forEach((team, index) => {
      statements.push(
        stmt(
          `INSERT INTO teams (id, game_id, name, position)
           SELECT ?3, ?1, ?4, ?5 WHERE ${guard}`,
          gameId,
          snapshot,
          team.id,
          team.name,
          index + 1
        ),
        stmt(
          `INSERT INTO team_players (team_id, game_player_id)
           SELECT ?1, j.value FROM json_each(?2) j
           WHERE EXISTS (SELECT 1 FROM teams WHERE id = ?1)`,
          team.id,
          JSON.stringify(team.playerIds)
        )
      );
    });
    const results = await this.db.batch(statements);
    return results[0]!.results.length > 0;
  }
}

const playersStatement = (gameId: string): Statement =>
  stmt(`SELECT ${PLAYER_COLUMNS} FROM game_players WHERE game_id = ?1 ORDER BY position`, gameId);

/** Statement 0 is the game row; 1 players, 2 teams, 3 team membership in insertion order. */
const gameStatements = (gameId: string): Statement[] => [
  stmt(`SELECT ${GAME_COLUMNS} FROM games WHERE id = ?1`, gameId),
  playersStatement(gameId),
  stmt(
    'SELECT id, game_id, name, position FROM teams WHERE game_id = ?1 ORDER BY position',
    gameId
  ),
  stmt(
    `SELECT tp.team_id, tp.game_player_id FROM team_players tp
     JOIN teams t ON t.id = tp.team_id WHERE t.game_id = ?1 ORDER BY tp.rowid`,
    gameId
  ),
];

const assembleGame = (rows: unknown[][]): Game | null => {
  const [gameRows, playerRows, teamRows, memberRows] = rows as [
    GameRow[],
    GamePlayerRow[],
    TeamRow[],
    TeamPlayerRow[],
  ];
  const gameRow = gameRows[0];
  if (!gameRow) return null;
  const players = playerRows.map(rowToPlayer);
  const byId = new Map(players.map((player) => [player.id, player]));
  const teams: Team[] = teamRows.map((team) => ({
    id: team.id,
    name: team.name,
    players: memberRows
      .filter((member) => member.team_id === team.id)
      .map((member) => byId.get(member.game_player_id))
      .filter((player): player is Player => player !== undefined),
  }));
  return rowToGame(gameRow, players, teams);
};

const rowToPlayer = (row: GamePlayerRow): Player => ({
  id: row.id,
  name: row.name,
  priority: row.priority === 1,
  notes: row.notes ?? undefined,
  timestamp: new Date(row.created_at),
});

const rowToGame = (row: GameRow, players: Player[], teams: Team[]): Game => ({
  id: row.id,
  roomId: row.room_id,
  players,
  teamCount: row.team_count,
  gameStatus: row.game_status as ServerGameStatus,
  teams,
  createdAt: new Date(row.created_at),
});
