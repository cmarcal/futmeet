import {
  isUniqueViolation,
  type D1PreparedStatement,
  type D1Result,
  type Db,
} from '@core/framework/d1/index.js';
import type { Player, PlayerRole, Game } from '@futmeet/shared/types';
import { generateGameId, generatePlayerId, sortTeams } from '@futmeet/shared/utils';
import type { DetailsColumns } from '@core/framework/d1/details.js';
import { GameQuery, rowToGame, rowToPlayer, rowsToTeams } from '@modules/game/query/index.js';
import type { GamePlayerRow, GameRow, TeamPlayerRow, TeamRow } from '@modules/game/entity/index.js';

interface RatingRow {
  id: string;
  rating_tenths: number;
}

type GameQueryFactory = (db: Db) => GameQuery;

type CreateFromRoomError = { ok: false; reason: 'room_not_found' | 'room_already_started' };
type CreateFromRoomOk = { ok: true; data: Game };
export type CreateFromRoomResult = CreateFromRoomOk | CreateFromRoomError;

/** Two requests can pick the same next position; the unique index rejects one and it tries again. */
const ADD_PLAYER_ATTEMPTS = 3;

/**
 * D1 has no interactive transaction: each write is one statement or one atomic `db.batch`.
 * See ADR 20261129-021.
 */
export class GameRepository {
  private readonly q: GameQuery;

  constructor(
    private readonly db: Db,
    queryFactory: GameQueryFactory = (d) => new GameQuery(d)
  ) {
    this.q = queryFactory(db);
  }

  async create(roomId?: string): Promise<Game> {
    const row = await this.q.insertGame(generateGameId(), roomId ?? null).first<GameRow>();
    return rowToGame(row!, [], []);
  }

  async findById(gameId: string): Promise<Game | null> {
    return (await this.read(gameId))?.game ?? null;
  }

  /** The game and, from the same batch, the results of the extra statements. null when the game is missing. */
  private async read(
    gameId: string,
    extra: D1PreparedStatement[] = []
  ): Promise<{ game: Game; extra: D1Result<unknown>[] } | null> {
    const [game, players, teams, junction, ...rest] = await this.db.batch<
      GameRow | GamePlayerRow | TeamRow | TeamPlayerRow
    >([
      this.q.selectGame(gameId),
      this.q.selectPlayersByGame(gameId),
      this.q.selectTeams(gameId),
      this.q.selectTeamPlayers(gameId),
      ...extra,
    ]);
    const row = game!.results[0] as GameRow | undefined;
    if (!row) return null;
    return {
      game: this.assemble(
        row,
        players!.results as GamePlayerRow[],
        teams!.results as TeamRow[],
        junction!.results as TeamPlayerRow[]
      ),
      extra: rest,
    };
  }

  /** The game started from a room, or null while the room has none. */
  async findByRoomId(roomId: string): Promise<Game | null> {
    const row = await this.q.selectGameByRoom(roomId).first<GameRow>();
    return row ? this.findById(row.id) : null;
  }

  /**
   * One batch: the game row (guarded by "room exists and has no game") and a player insert per room
   * player, each guarded by "the new game row exists". A rejected guard leaves nothing behind, and a
   * failing statement rolls the whole batch back, so there is never a game without its players.
   */
  async createFromRoom(roomId: string, players: Player[]): Promise<CreateFromRoomResult> {
    const id = generateGameId();
    const results = await this.db.batch<GameRow | DetailsColumns>([
      this.q.insertGameForRoom(id, roomId),
      ...players.map((player, i) =>
        this.q.insertPlayerIfGameExists(generatePlayerId(), id, player, i, player.id)
      ),
      this.q.selectRoomDetails(roomId),
    ]);
    const gameRow = results[0]!.results[0] as GameRow | undefined;
    if (!gameRow) {
      const room = await this.q.selectRoomExists(roomId).first();
      return { ok: false, reason: room ? 'room_already_started' : 'room_not_found' };
    }
    // The details are read in the same batch, after the insert, so they are the ones the game started with.
    const detailsRow = results[results.length - 1]!.results[0] as DetailsColumns | undefined;
    return { ok: true, data: rowToGame({ ...gameRow, ...detailsRow }, players, []) };
  }

  async addPlayer(
    gameId: string,
    name: string,
    notes?: string,
    role?: PlayerRole
  ): Promise<Player> {
    for (let attempt = 1; ; attempt++) {
      try {
        const row = await this.q
          .insertPlayerAtEnd(generatePlayerId(), gameId, name, notes ?? null, role ?? null)
          .first<GamePlayerRow>();
        return rowToPlayer(row!);
      } catch (err) {
        if (!isUniqueViolation(err) || attempt >= ADD_PLAYER_ATTEMPTS) throw err;
      }
    }
  }

  async removePlayer(gameId: string, playerId: string): Promise<boolean> {
    const results = await this.db.batch(this.q.positions.removeStatements(gameId, playerId));
    return results[1]!.results.length > 0;
  }

  async setPriority(gameId: string, playerId: string, priority: boolean): Promise<Player | null> {
    const row = await this.q
      .updatePlayerPriority(gameId, playerId, priority)
      .first<GamePlayerRow>();
    return row ? rowToPlayer(row) : null;
  }

  async setRole(gameId: string, playerId: string, role: PlayerRole | null): Promise<Player | null> {
    const row = await this.q.updatePlayerRole(gameId, playerId, role).first<GamePlayerRow>();
    return row ? rowToPlayer(row) : null;
  }

  async reorder(gameId: string, fromIndex: number, toIndex: number): Promise<boolean> {
    if (fromIndex < 0 || toIndex < 0) return false;
    if (fromIndex === toIndex) {
      const count = await this.q.positions.countStatement(gameId).first<{ n: number }>();
      return count!.n > fromIndex;
    }
    const results = await this.db.batch(
      this.q.positions.moveStatements(gameId, fromIndex, toIndex)
    );
    return results[0]!.meta.changes === Math.abs(fromIndex - toIndex) + 1;
  }

  async setTeamCount(gameId: string, teamCount: number): Promise<Game | null> {
    // The update returns the bare row; the select after it carries the room's details.
    const [, game, players, teams, junction] = await this.db.batch<
      GameRow | GamePlayerRow | TeamRow | TeamPlayerRow
    >([
      this.q.updateTeamCount(gameId, teamCount),
      this.q.selectGame(gameId),
      this.q.selectPlayersByGame(gameId),
      this.q.selectTeams(gameId),
      this.q.selectTeamPlayers(gameId),
    ]);
    const row = game!.results[0] as GameRow | undefined;
    if (!row) return null;
    return this.assemble(
      row,
      players!.results as GamePlayerRow[],
      teams!.results as TeamRow[],
      junction!.results as TeamPlayerRow[]
    );
  }

  /**
   * Reads the game, sorts in memory (teams of `playersPerTeam` filled one after another when it is given
   * and matches the stored team count), then replaces the teams in one batch. Two concurrent sorts each
   * replace the previous teams completely, so the last one wins and the result is never a mix. A player
   * added between the read and the write is not on a team until the next sort; a player removed in
   * between makes the team_players insert fail its foreign key and the batch rolls back.
   */
  async sort(gameId: string, playersPerTeam?: number): Promise<Game | null> {
    const read = await this.read(gameId, [this.q.selectRatings(gameId)]);
    if (!read) return null;
    const { game } = read;
    const ratings = new Map(
      (read.extra[0]!.results as RatingRow[]).map((r) => [r.id, r.rating_tenths])
    );

    const sortedTeams = sortTeams(
      game.players,
      game.teamCount,
      playersPerTeam,
      undefined,
      ratings.size > 0 ? ratings : undefined
    );
    const statements = [this.q.deleteTeamsByGame(gameId)];
    sortedTeams.forEach((team, i) => {
      const teamId = generatePlayerId();
      team.id = teamId;
      statements.push(this.q.insertTeam(teamId, gameId, team.name, i + 1));
      for (const player of team.players) {
        statements.push(this.q.insertTeamPlayer(teamId, player.id));
      }
    });
    statements.push(this.q.updateGameStatus(gameId, 'complete'));
    await this.db.batch(statements);

    return { ...game, gameStatus: 'complete', teams: sortedTeams };
  }

  private assemble(
    game: GameRow,
    playerRows: GamePlayerRow[],
    teamRows: TeamRow[],
    junctionRows: TeamPlayerRow[]
  ): Game {
    const players = playerRows.map(rowToPlayer);
    return rowToGame(game, players, rowsToTeams(teamRows, junctionRows, players));
  }
}
