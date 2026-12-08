import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import type { Db } from '@core/framework/d1/index.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { GameRepository } from '../index.js';

let d1: TestD1;
let repo: GameRepository;
let rooms: RoomRepository;

const details = {
  time: '20:00',
  placeName: 'Quadra',
  mapUrl: null,
  costPerPlayerCents: 0,
  maxPlayers: 12,
};

beforeAll(async () => {
  d1 = await createTestD1();
  repo = new GameRepository(d1.db);
  rooms = new RoomRepository(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await resetD1(d1.db);
});

/** A game from a room whose players carry these ratings, in order. */
const startGame = async (ratings: (number | null)[]): Promise<string> => {
  const created = await rooms.createWithPlayers({
    players: ratings.map((r, i) => ({ name: `P${i}`, role: null, ratingTenths: r })),
    details,
  });
  const room = await rooms.findById(created.roomId);
  const result = await repo.createFromRoom(created.roomId, room!.players);
  if (!result.ok) throw new Error('expected the game to start');
  return result.data.id;
};

const ratingRows = async (gameId: string): Promise<unknown[]> =>
  (
    await d1.db
      .prepare('SELECT name, rating_tenths FROM game_players WHERE game_id = ? ORDER BY position')
      .bind(gameId)
      .all()
  ).results;

describe('createFromRoom ratings', () => {
  it('copies the rating of each room player and NULL when there is none', async () => {
    const id = await startGame([90, null, 10]);
    expect(await ratingRows(id)).toEqual([
      { name: 'P0', rating_tenths: 90 },
      { name: 'P1', rating_tenths: null },
      { name: 'P2', rating_tenths: 10 },
    ]);
  });

  it('keeps the batch at one round trip and returns no rating', async () => {
    const batches: number[] = [];
    const spy: Db = {
      prepare: (sql) => d1.db.prepare(sql),
      batch: (statements) => {
        batches.push(statements.length);
        return d1.db.batch(statements);
      },
    };
    const created = await rooms.createWithPlayers({
      players: [{ name: 'Ana', role: null, ratingTenths: 80 }],
      details,
    });
    const room = await rooms.findById(created.roomId);
    const result = await new GameRepository(spy).createFromRoom(created.roomId, room!.players);
    expect(batches).toEqual([3]);
    expect(JSON.stringify(result)).not.toMatch(/rating/i);
  });

  it('gives a player added to the game later no rating', async () => {
    const id = await startGame([90, 10]);
    const added = await repo.addPlayer(id, 'Guest');
    expect(JSON.stringify(added)).not.toMatch(/rating/i);
    expect(await ratingRows(id)).toContainEqual({ name: 'Guest', rating_tenths: null });
  });
});

describe('sort with ratings', () => {
  it('reads the ratings in the same batch as the game', async () => {
    const id = await startGame([90, 10, 90, 10]);
    const sizes: number[] = [];
    const spy: Db = {
      prepare: (sql) => d1.db.prepare(sql),
      batch: (statements) => {
        sizes.push(statements.length);
        return d1.db.batch(statements);
      },
    };
    await new GameRepository(spy).sort(id);
    expect(sizes[0]).toBe(5);
  });

  it('puts one strong and one weak player on each team, draw after draw', async () => {
    const id = await startGame([90, 10, 90, 10]);
    const strong = new Set(['P0', 'P2']);
    for (let i = 0; i < 30; i++) {
      const sorted = await repo.sort(id);
      expect(sorted!.teams).toHaveLength(2);
      for (const team of sorted!.teams) {
        expect(team.players.filter((p) => strong.has(p.name))).toHaveLength(1);
        expect(team.players).toHaveLength(2);
      }
    }
  });

  it('sorts a game without ratings as before and no response carries a rating', async () => {
    const id = await startGame([null, null, null, null]);
    const sorted = await repo.sort(id);
    expect(sorted!.teams.flatMap((t) => t.players)).toHaveLength(4);
    expect(JSON.stringify(sorted)).not.toMatch(/rating/i);
    expect(JSON.stringify(await repo.findById(id))).not.toMatch(/rating/i);
  });

  it('keeps the ratings in the stored game across a re-sort', async () => {
    const id = await startGame([90, 10, 90, 10]);
    await repo.sort(id);
    await repo.sort(id);
    expect(await ratingRows(id)).toHaveLength(4);
    expect(JSON.stringify(await repo.findById(id))).not.toMatch(/rating/i);
  });
});
