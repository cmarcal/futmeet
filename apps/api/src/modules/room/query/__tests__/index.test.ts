import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Db, stmt, type D1Database } from '@core/framework/d1/index.js';
import {
  createTestDatabase,
  rows,
  type TestDatabase,
} from '@core/framework/d1/__tests__/testDatabase.js';
import { RoomQuery } from '@modules/room/query/index.js';

let database: TestDatabase;
let query: RoomQuery;

const ROOM = 'r'.repeat(21);
const PLAYER = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

beforeEach(async () => {
  database = createTestDatabase();
  query = new RoomQuery(database.db);
  await query.insertRoom(ROOM);
});

afterEach(() => database.d1.close());

describe('RoomQuery.insertRoom and findById', () => {
  it('returns the room with a Date createdAt and no players', async () => {
    const room = await query.findById(ROOM);
    expect(room).toEqual({ id: ROOM, players: [], createdAt: expect.any(Date) });
    expect(Number.isNaN(room!.createdAt.getTime())).toBe(false);
  });

  it('returns null for a missing room', async () => {
    expect(await query.findById('missing')).toBeNull();
  });

  it('reads the room and its players in one batch', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    const batch = database.d1.batch;
    let batches = 0;
    const counting: D1Database = {
      prepare: database.d1.prepare,
      batch: (statements) => {
        batches++;
        return batch(statements);
      },
    };
    const room = await new RoomQuery(new Db(counting)).findById(ROOM);
    expect(room?.players).toHaveLength(1);
    expect(batches).toBe(1);
  });
});

describe('RoomQuery.insertPlayer', () => {
  it('reports the guard facts together with the inserted player', async () => {
    const { state, player } = await query.insertPlayer(PLAYER(1), ROOM, 'Ana', 'note');
    expect(state).toEqual({
      roomExists: true,
      started: false,
      playerExists: false,
      playerCount: 0,
    });
    expect(player).toEqual({
      id: PLAYER(1),
      name: 'Ana',
      notes: 'note',
      priority: false,
      timestamp: expect.any(Date),
    });
  });

  it('returns no player for a missing room', async () => {
    const result = await query.insertPlayer(PLAYER(1), 'missing', 'Ana', null);
    expect(result.player).toBeNull();
    expect(result.state.roomExists).toBe(false);
  });

  it('returns no player once a game exists', async () => {
    await database.db.run(stmt('INSERT INTO games (id, room_id) VALUES (?1, ?2)', 'g', ROOM));
    const result = await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    expect(result.player).toBeNull();
    expect(result.state).toMatchObject({ roomExists: true, started: true });
  });

  it('lets the database reject names longer than 50 characters', async () => {
    await expect(query.insertPlayer(PLAYER(1), ROOM, 'x'.repeat(51), null)).rejects.toThrow(
      /CHECK constraint failed/
    );
  });

  it('surfaces a UNIQUE violation when the position index is hit', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    await expect(
      database.db.run(
        stmt(
          'INSERT INTO room_players (id, room_id, name, position) VALUES (?1, ?2, ?3, 0)',
          PLAYER(2),
          ROOM,
          'Dup'
        )
      )
    ).rejects.toThrow(/UNIQUE constraint failed/);
  });
});

describe('RoomQuery.selectPlayersByRoom and checkRoomHasGame', () => {
  it('orders by position and maps priority 0/1 to a boolean', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    await query.insertPlayer(PLAYER(2), ROOM, 'Bia', null);
    await query.updatePlayerPriority(ROOM, PLAYER(2), true);
    expect((await query.selectPlayersByRoom(ROOM)).map((p) => [p.name, p.priority])).toEqual([
      ['Ana', false],
      ['Bia', true],
    ]);
    expect(
      (
        await rows<{ priority: number }>(
          database,
          'SELECT priority FROM room_players ORDER BY position'
        )
      ).map((row) => row.priority)
    ).toEqual([0, 1]);
  });

  it('checkRoomHasGame follows the games table', async () => {
    expect(await query.checkRoomHasGame(ROOM)).toBe(false);
    await database.db.run(stmt('INSERT INTO games (id, room_id) VALUES (?1, ?2)', 'g', ROOM));
    expect(await query.checkRoomHasGame(ROOM)).toBe(true);
  });
});

describe('RoomQuery.deletePlayer', () => {
  it('reports whether a row was removed and whether the player existed beforehand', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    const removed = await query.deletePlayer(ROOM, PLAYER(1));
    expect(removed.deleted).toBe(true);
    expect(removed.state.playerExists).toBe(true);
    const again = await query.deletePlayer(ROOM, PLAYER(1));
    expect(again.deleted).toBe(false);
    expect(again.state.playerExists).toBe(false);
  });
});

describe('RoomQuery.reorderPlayers', () => {
  beforeEach(async () => {
    for (let i = 1; i <= 3; i++) await query.insertPlayer(PLAYER(i), ROOM, `P${i}`, null);
  });

  it('reports the player count and moved=true for valid indices', async () => {
    const result = await query.reorderPlayers(ROOM, 0, 2);
    expect(result.moved).toBe(true);
    expect(result.state.playerCount).toBe(3);
    expect((await query.selectPlayersByRoom(ROOM)).map((p) => p.name)).toEqual(['P2', 'P3', 'P1']);
  });

  it.each([
    [0, 3],
    [-1, 1],
  ])('reports moved=false and leaves the list alone for (%i, %i)', async (from, to) => {
    const result = await query.reorderPlayers(ROOM, from, to);
    expect(result.moved).toBe(false);
    expect((await query.selectPlayersByRoom(ROOM)).map((p) => p.name)).toEqual(['P1', 'P2', 'P3']);
  });

  it('leaves no parked (negative) positions behind', async () => {
    await query.reorderPlayers(ROOM, 2, 0);
    await query.reorderPlayers(ROOM, 0, 1);
    const negatives = await rows(database, 'SELECT id FROM room_players WHERE position < 0');
    expect(negatives).toEqual([]);
  });
});

describe('RoomQuery.deleteAllPlayers', () => {
  it('returns the guard facts and removes the players', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    const state = await query.deleteAllPlayers(ROOM);
    expect(state).toMatchObject({ roomExists: true, started: false });
    expect(await query.selectPlayersByRoom(ROOM)).toEqual([]);
  });

  it('keeps the players of a started room', async () => {
    await query.insertPlayer(PLAYER(1), ROOM, 'Ana', null);
    await database.db.run(stmt('INSERT INTO games (id, room_id) VALUES (?1, ?2)', 'g', ROOM));
    const state = await query.deleteAllPlayers(ROOM);
    expect(state.started).toBe(true);
    expect(await query.selectPlayersByRoom(ROOM)).toHaveLength(1);
  });
});
