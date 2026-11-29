import { isUniqueViolation, type Db } from '@core/framework/d1/index.js';
import { GameQuery, sortSnapshot } from '@modules/game/query/index.js';
import { GameNotFound } from '@modules/game/error/index.js';
import type { Player, Game } from '@futmeet/shared/types';
import { generateGameId, generatePlayerId, sortTeams } from '@futmeet/shared/utils';

type GameQueryFactory = (db: Db) => GameQuery;

type CreateFromRoomError = { ok: false; reason: 'room_not_found' | 'room_already_started' };
type CreateFromRoomOk = { ok: true; data: Game };
export type CreateFromRoomResult = CreateFromRoomOk | CreateFromRoomError;

/** Position allocation is one statement, so a clash needs a bug or a manual write; retry a few times anyway. */
const MAX_POSITION_ATTEMPTS = 3;
/** A sort is recomputed when the game's players or team count changed under it; this many tries at most. */
const MAX_SORT_ATTEMPTS = 3;

/**
 * D1 has no interactive transactions, so no method here reads, decides in JS and then writes unguarded.
 * Each write is one statement or one `db.batch()` (atomic) whose SQL carries the guards.
 */
export class GameRepository {
  constructor(
    private readonly db: Db,
    private readonly queryFactory: GameQueryFactory = (db) => new GameQuery(db)
  ) {}

  async create(roomId?: string): Promise<Game> {
    const id = generateGameId();
    return this.queryFactory(this.db).insertGame(id, roomId ?? null);
  }

  async findById(gameId: string): Promise<Game | null> {
    return this.queryFactory(this.db).findById(gameId);
  }

  async createFromRoom(roomId: string, players: Player[]): Promise<CreateFromRoomResult> {
    const outcome = await this.queryFactory(this.db).createFromRoom(
      generateGameId(),
      roomId,
      players.map((player) => ({
        id: generatePlayerId(),
        name: player.name,
        priority: player.priority,
        notes: player.notes ?? null,
      }))
    );
    if (outcome.game) return { ok: true, data: { ...outcome.game, players } };
    if (!outcome.roomExists) return { ok: false, reason: 'room_not_found' };
    if (outcome.started) return { ok: false, reason: 'room_already_started' };
    throw new Error('Game insert returned no row');
  }

  /** Throws `GameNotFound` when the game was deleted after the service checked it. */
  async addPlayer(gameId: string, name: string, notes?: string): Promise<Player> {
    const q = this.queryFactory(this.db);
    for (let attempt = 1; ; attempt++) {
      try {
        const player = await q.insertPlayer(generatePlayerId(), gameId, name, notes ?? null);
        if (!player) throw new GameNotFound(gameId);
        return player;
      } catch (err) {
        if (!isUniqueViolation(err) || attempt >= MAX_POSITION_ATTEMPTS) throw err;
      }
    }
  }

  async removePlayer(gameId: string, playerId: string): Promise<boolean> {
    return this.queryFactory(this.db).deletePlayer(gameId, playerId);
  }

  async setPriority(gameId: string, playerId: string, priority: boolean): Promise<Player | null> {
    return this.queryFactory(this.db).updatePlayerPriority(gameId, playerId, priority);
  }

  async reorder(gameId: string, fromIndex: number, toIndex: number): Promise<boolean> {
    return this.queryFactory(this.db).reorderPlayers(gameId, fromIndex, toIndex);
  }

  async setTeamCount(gameId: string, teamCount: number): Promise<Game | null> {
    return this.queryFactory(this.db).updateTeamCount(gameId, teamCount);
  }

  /**
   * Sorting reads the players, computes the teams in JS and writes them in one guarded batch. The write
   * applies only if the players (ids, order, priority) and team count are still the ones the sort used;
   * otherwise it changes nothing and the sort is recomputed from fresh data. Two concurrent sorts both
   * succeed and the later write wins, leaving a complete set of teams.
   */
  async sort(gameId: string): Promise<Game | null> {
    const q = this.queryFactory(this.db);
    for (let attempt = 1; attempt <= MAX_SORT_ATTEMPTS; attempt++) {
      const game = await q.findById(gameId);
      if (!game) return null;

      const teams = sortTeams(game.players, game.teamCount);
      const applied = await q.replaceTeams(
        gameId,
        sortSnapshot(game.teamCount, game.players),
        teams.map((team) => ({
          id: team.id,
          name: team.name,
          playerIds: team.players.map((player) => player.id),
        }))
      );
      if (applied) return { ...game, gameStatus: 'complete', teams };
    }
    throw new Error(`Game ${gameId} kept changing while teams were being sorted`);
  }
}
