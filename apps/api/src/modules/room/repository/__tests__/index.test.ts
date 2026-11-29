import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stmt } from '@core/framework/d1/index.js';
import {
  createTestDatabase,
  positionsOf,
  type TestDatabase,
} from '@core/framework/d1/__tests__/testDatabase.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { RoomQuery } from '@modules/room/query/index.js';

let database: TestDatabase;
let repo: RoomRepository;

beforeEach(() => {
  database = createTestDatabase();
  repo = new RoomRepository(database.db);
});

afterEach(() => database.d1.close());

const startGame = async (roomId: string): Promise<void> => {
  await database.db.run(stmt('INSERT INTO games (id, room_id) VALUES (?1, ?2)', 'game-1', roomId));
};

const names = async (roomId: string): Promise<string[]> =>
  ((await repo.findById(roomId))?.players ?? []).map((player) => player.name);

const positions = (roomId: string): Promise<number[]> =>
  positionsOf(database, 'room_players', 'room_id', roomId);

const seed = async (count: number): Promise<{ roomId: string; ids: string[] }> => {
  const room = await repo.create();
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const result = await repo.addPlayer(room.id, `P${i}`);
    if (!result.ok) throw new Error('seed failed');
    ids.push(result.data.id);
  }
  return { roomId: room.id, ids };
};

describe('RoomRepository.create and findById', () => {
  it('creates an empty room that can be read back', async () => {
    const room = await repo.create();
    expect(room.id).toHaveLength(21);
    expect(room.players).toEqual([]);
    expect(room.createdAt).toBeInstanceOf(Date);
    expect(await repo.findById(room.id)).toEqual(room);
  });

  it('serializes timestamps as the ISO strings the Postgres driver produced', async () => {
    const room = await repo.create();
    expect(JSON.parse(JSON.stringify(room)).createdAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
    );
  });

  it('returns null for an unknown room', async () => {
    expect(await repo.findById('missing')).toBeNull();
  });

  it('returns players in position order with boolean priority and optional notes', async () => {
    const room = await repo.create();
    await repo.addPlayer(room.id, 'Ana', 'goalkeeper');
    const second = await repo.addPlayer(room.id, 'Bia');
    if (!second.ok) throw new Error('unexpected');
    await repo.setPriority(room.id, second.data.id, true);

    const found = await repo.findById(room.id);
    expect(found?.players).toEqual([
      expect.objectContaining({ name: 'Ana', priority: false, notes: 'goalkeeper' }),
      expect.objectContaining({ name: 'Bia', priority: true, notes: undefined }),
    ]);
    expect(found?.players[0]?.timestamp).toBeInstanceOf(Date);
  });
});

describe('RoomRepository.hasGame', () => {
  it('is false until a game is started from the room', async () => {
    const room = await repo.create();
    expect(await repo.hasGame(room.id)).toBe(false);
    await startGame(room.id);
    expect(await repo.hasGame(room.id)).toBe(true);
  });
});

describe('RoomRepository.addPlayer', () => {
  it('appends players at positions 0, 1, 2 with priority off', async () => {
    const room = await repo.create();
    const first = await repo.addPlayer(room.id, 'Ana');
    await repo.addPlayer(room.id, 'Bia', 'late');
    await repo.addPlayer(room.id, 'Caio');

    expect(first).toEqual({
      ok: true,
      data: expect.objectContaining({ name: 'Ana', priority: false, notes: undefined }),
    });
    expect(await names(room.id)).toEqual(['Ana', 'Bia', 'Caio']);
    expect(await positions(room.id)).toEqual([0, 1, 2]);
  });

  it('answers room_not_found for a missing room and writes nothing', async () => {
    expect(await repo.addPlayer('missing', 'Ana')).toEqual({ ok: false, reason: 'room_not_found' });
    expect(await positionsOf(database, 'room_players', 'room_id', 'missing')).toEqual([]);
  });

  it('answers room_already_started once a game exists and writes nothing', async () => {
    const room = await repo.create();
    await startGame(room.id);
    expect(await repo.addPlayer(room.id, 'Ana')).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect(await names(room.id)).toEqual([]);
  });

  it('numbers each room independently', async () => {
    const a = await repo.create();
    const b = await repo.create();
    await repo.addPlayer(a.id, 'A1');
    await repo.addPlayer(a.id, 'A2');
    await repo.addPlayer(b.id, 'B1');
    expect(await positions(a.id)).toEqual([0, 1]);
    expect(await positions(b.id)).toEqual([0]);
  });

  describe('when a position clash is reported', () => {
    const clash = (): Error =>
      new Error('D1_ERROR: UNIQUE constraint failed: room_players.room_id');
    const withInsert = (insertPlayer: ReturnType<typeof vi.fn>): RoomRepository =>
      new RoomRepository(database.db, () => ({ insertPlayer }) as unknown as RoomQuery);

    it('retries and returns the player from the next attempt', async () => {
      const player = { id: 'p' };
      const insertPlayer = vi
        .fn()
        .mockRejectedValueOnce(clash())
        .mockRejectedValueOnce(clash())
        .mockResolvedValue({ state: {}, player });
      expect(await withInsert(insertPlayer).addPlayer('r', 'Ana')).toEqual({
        ok: true,
        data: player,
      });
      expect(insertPlayer).toHaveBeenCalledTimes(3);
    });

    it('gives up after three attempts and rethrows', async () => {
      const insertPlayer = vi.fn().mockRejectedValue(clash());
      await expect(withInsert(insertPlayer).addPlayer('r', 'Ana')).rejects.toThrow(
        'UNIQUE constraint failed'
      );
      expect(insertPlayer).toHaveBeenCalledTimes(3);
    });

    it('does not retry other errors', async () => {
      const insertPlayer = vi.fn().mockRejectedValue(new Error('D1_ERROR: no such table'));
      await expect(withInsert(insertPlayer).addPlayer('r', 'Ana')).rejects.toThrow('no such table');
      expect(insertPlayer).toHaveBeenCalledTimes(1);
    });

    it('fails loudly if no row came back although the guards passed', async () => {
      const insertPlayer = vi.fn().mockResolvedValue({
        state: { roomExists: true, started: false },
        player: null,
      });
      await expect(withInsert(insertPlayer).addPlayer('r', 'Ana')).rejects.toThrow(
        'returned no row'
      );
    });
  });
});

describe('RoomRepository.removePlayer', () => {
  it.each([
    ['first', 0],
    ['middle', 2],
    ['last', 4],
  ])('removes the %s player and keeps positions 0..n-1', async (_label, index) => {
    const { roomId, ids } = await seed(5);
    expect(await repo.removePlayer(roomId, ids[index]!)).toEqual({ ok: true, data: undefined });

    const expected = ['P0', 'P1', 'P2', 'P3', 'P4'].filter((_, i) => i !== index);
    expect(await names(roomId)).toEqual(expected);
    expect(await positions(roomId)).toEqual([0, 1, 2, 3]);
  });

  it('removes the only player', async () => {
    const { roomId, ids } = await seed(1);
    expect(await repo.removePlayer(roomId, ids[0]!)).toEqual({ ok: true, data: undefined });
    expect(await positions(roomId)).toEqual([]);
  });

  it('can remove every player one after another from the front', async () => {
    const { roomId, ids } = await seed(6);
    for (const id of ids) {
      expect((await repo.removePlayer(roomId, id)).ok).toBe(true);
    }
    expect(await positions(roomId)).toEqual([]);
  });

  it('does not collide on the unique position index with many players behind the removed one', async () => {
    const { roomId, ids } = await seed(40);
    expect((await repo.removePlayer(roomId, ids[0]!)).ok).toBe(true);
    expect(await positions(roomId)).toEqual(Array.from({ length: 39 }, (_, i) => i));
    expect((await names(roomId))[0]).toBe('P1');
  });

  it('closes the gap when rows were inserted in a different order than their positions', async () => {
    // A plain `position = position - 1` fails here with a UNIQUE violation, because SQLite updates the
    // rows in rowid order and checks the unique index row by row.
    const { roomId, ids } = await seed(6);
    await repo.reorder(roomId, 5, 0);
    await repo.reorder(roomId, 3, 1);
    const before = await names(roomId);

    expect((await repo.removePlayer(roomId, ids[2]!)).ok).toBe(true);

    expect(await names(roomId)).toEqual(before.filter((name) => name !== 'P2'));
    expect(await positions(roomId)).toEqual([0, 1, 2, 3, 4]);
  });

  it('answers player_not_found for an unknown player and leaves positions alone', async () => {
    const { roomId } = await seed(3);
    expect(await repo.removePlayer(roomId, 'nobody')).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await positions(roomId)).toEqual([0, 1, 2]);
  });

  it('does not remove a player that belongs to another room', async () => {
    const a = await seed(2);
    const b = await seed(2);
    expect(await repo.removePlayer(a.roomId, b.ids[0]!)).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await positions(b.roomId)).toEqual([0, 1]);
    expect(await positions(a.roomId)).toEqual([0, 1]);
  });

  it('answers room_not_found', async () => {
    expect(await repo.removePlayer('missing', 'x')).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
  });

  it('answers room_already_started and keeps the players', async () => {
    const { roomId, ids } = await seed(3);
    await startGame(roomId);
    expect(await repo.removePlayer(roomId, ids[0]!)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect(await positions(roomId)).toEqual([0, 1, 2]);
  });
});

describe('RoomRepository.setPriority', () => {
  it('sets and clears the flag and returns the player', async () => {
    const { roomId, ids } = await seed(2);
    expect(await repo.setPriority(roomId, ids[1]!, true)).toEqual({
      ok: true,
      data: expect.objectContaining({ id: ids[1], priority: true }),
    });
    expect(await repo.setPriority(roomId, ids[1]!, false)).toEqual({
      ok: true,
      data: expect.objectContaining({ id: ids[1], priority: false }),
    });
  });

  it('answers player_not_found, room_not_found and room_already_started', async () => {
    const { roomId, ids } = await seed(1);
    expect(await repo.setPriority(roomId, 'nobody', true)).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await repo.setPriority('missing', ids[0]!, true)).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
    await startGame(roomId);
    expect(await repo.setPriority(roomId, ids[0]!, true)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect((await repo.findById(roomId))?.players[0]?.priority).toBe(false);
  });
});

describe('RoomRepository.reorder', () => {
  it('moves a player forward and back like Array#splice', async () => {
    const { roomId } = await seed(5);
    expect(await repo.reorder(roomId, 0, 3)).toEqual({ ok: true, data: undefined });
    expect(await names(roomId)).toEqual(['P1', 'P2', 'P3', 'P0', 'P4']);
    expect(await repo.reorder(roomId, 4, 1)).toEqual({ ok: true, data: undefined });
    expect(await names(roomId)).toEqual(['P1', 'P4', 'P2', 'P3', 'P0']);
    expect(await positions(roomId)).toEqual([0, 1, 2, 3, 4]);
  });

  it('matches Array#splice for every pair of indices', async () => {
    const count = 5;
    for (let from = 0; from < count; from++) {
      for (let to = 0; to < count; to++) {
        const { roomId } = await seed(count);
        const expected = Array.from({ length: count }, (_, i) => `P${i}`);
        expected.splice(to, 0, expected.splice(from, 1)[0]!);

        expect((await repo.reorder(roomId, from, to)).ok).toBe(true);
        expect(await names(roomId)).toEqual(expected);
        expect(await positions(roomId)).toEqual([0, 1, 2, 3, 4]);
      }
    }
  });

  it('accepts moving a player onto its own index', async () => {
    const { roomId } = await seed(3);
    expect(await repo.reorder(roomId, 1, 1)).toEqual({ ok: true, data: undefined });
    expect(await names(roomId)).toEqual(['P0', 'P1', 'P2']);
  });

  it.each([
    [-1, 0],
    [0, -1],
    [3, 0],
    [0, 3],
    [7, 9],
  ])('answers invalid_indices for (%i, %i) and changes nothing', async (from, to) => {
    const { roomId } = await seed(3);
    expect(await repo.reorder(roomId, from, to)).toEqual({ ok: false, reason: 'invalid_indices' });
    expect(await names(roomId)).toEqual(['P0', 'P1', 'P2']);
    expect(await positions(roomId)).toEqual([0, 1, 2]);
  });

  it('answers invalid_indices for an empty room', async () => {
    const room = await repo.create();
    expect(await repo.reorder(room.id, 0, 0)).toEqual({ ok: false, reason: 'invalid_indices' });
  });

  it('answers room_not_found and room_already_started before looking at the indices', async () => {
    expect(await repo.reorder('missing', 0, 1)).toEqual({ ok: false, reason: 'room_not_found' });
    const { roomId } = await seed(3);
    await startGame(roomId);
    expect(await repo.reorder(roomId, 0, 1)).toEqual({ ok: false, reason: 'room_already_started' });
    expect(await names(roomId)).toEqual(['P0', 'P1', 'P2']);
  });
});

describe('RoomRepository.clearPlayers', () => {
  it('removes every player of the room and only of that room', async () => {
    const a = await seed(3);
    const b = await seed(2);
    expect(await repo.clearPlayers(a.roomId)).toEqual({ ok: true, data: undefined });
    expect(await positions(a.roomId)).toEqual([]);
    expect(await positions(b.roomId)).toEqual([0, 1]);
  });

  it('succeeds on an empty room and lets new players start at 0 again', async () => {
    const { roomId } = await seed(2);
    await repo.clearPlayers(roomId);
    expect(await repo.clearPlayers(roomId)).toEqual({ ok: true, data: undefined });
    await repo.addPlayer(roomId, 'Again');
    expect(await positions(roomId)).toEqual([0]);
  });

  it('answers room_not_found and room_already_started', async () => {
    expect(await repo.clearPlayers('missing')).toEqual({ ok: false, reason: 'room_not_found' });
    const { roomId } = await seed(2);
    await startGame(roomId);
    expect(await repo.clearPlayers(roomId)).toEqual({ ok: false, reason: 'room_already_started' });
    expect(await positions(roomId)).toEqual([0, 1]);
  });
});

describe('concurrent writes on one room', () => {
  const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

  it('gives N parallel addPlayer calls N distinct, gap-free positions without any retry', async () => {
    const room = await repo.create();
    const spy = vi.spyOn(RoomQuery.prototype, 'insertPlayer');

    const results = await Promise.all(range(40).map((i) => repo.addPlayer(room.id, `P${i}`)));

    expect(results.every((result) => result.ok)).toBe(true);
    expect(spy).toHaveBeenCalledTimes(40);
    expect(await positions(room.id)).toEqual(range(40));
    expect(new Set(await names(room.id)).size).toBe(40);
    spy.mockRestore();
  });

  it('keeps rooms independent when adds to several rooms interleave', async () => {
    const rooms = [await repo.create(), await repo.create(), await repo.create()];
    await Promise.all(range(30).map((i) => repo.addPlayer(rooms[i % 3]!.id, `P${i}`)));
    for (const room of rooms) expect(await positions(room.id)).toEqual(range(10));
  });

  it('keeps positions contiguous when removals run in parallel', async () => {
    const { roomId, ids } = await seed(20);
    const doomed = ids.filter((_, i) => i % 3 === 0);
    const results = await Promise.all(doomed.map((id) => repo.removePlayer(roomId, id)));

    expect(results.every((result) => result.ok)).toBe(true);
    expect(await positions(roomId)).toEqual(range(20 - doomed.length));
    expect((await names(roomId)).sort()).toEqual(
      ids
        .map((_, i) => `P${i}`)
        .filter((_, i) => i % 3 !== 0)
        .sort()
    );
  });

  it('answers player_not_found for the loser when two requests remove the same player', async () => {
    const { roomId, ids } = await seed(4);
    const results = await Promise.all([
      repo.removePlayer(roomId, ids[1]!),
      repo.removePlayer(roomId, ids[1]!),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, reason: 'player_not_found' });
    expect(await positions(roomId)).toEqual([0, 1, 2]);
  });

  it('keeps a permutation with contiguous positions when reorders run in parallel', async () => {
    const { roomId } = await seed(12);
    const moves = range(30).map((i) => [(i * 5) % 12, (i * 7 + 3) % 12] as const);
    const results = await Promise.all(moves.map(([from, to]) => repo.reorder(roomId, from, to)));

    expect(results.every((result) => result.ok)).toBe(true);
    expect(await positions(roomId)).toEqual(range(12));
    expect((await names(roomId)).sort()).toEqual(
      range(12)
        .map((i) => `P${i}`)
        .sort()
    );
  });

  it('keeps positions contiguous with adds, removes, reorders and priority toggles mixed', async () => {
    const { roomId, ids } = await seed(10);
    const work: Promise<unknown>[] = [];
    for (let i = 0; i < 10; i++) work.push(repo.addPlayer(roomId, `N${i}`));
    for (let i = 0; i < 4; i++) work.push(repo.removePlayer(roomId, ids[i * 2]!));
    for (let i = 0; i < 6; i++) work.push(repo.reorder(roomId, 0, 4));
    for (let i = 0; i < 5; i++) work.push(repo.setPriority(roomId, ids[i * 2 + 1]!, true));
    await Promise.all(work);

    const total = 10 + 10 - 4;
    expect(await positions(roomId)).toEqual(range(total));
    expect(await names(roomId)).toHaveLength(total);
  });

  it('refuses writes that race with the start of a game without leaving a half-applied state', async () => {
    const { roomId, ids } = await seed(5);
    const outcomes = await Promise.all([
      repo.removePlayer(roomId, ids[0]!),
      startGame(roomId),
      repo.addPlayer(roomId, 'Late'),
    ]);
    const positionsAfter = await positions(roomId);
    expect(positionsAfter).toEqual(range(positionsAfter.length));
    expect(outcomes).toHaveLength(3);
  });
});
