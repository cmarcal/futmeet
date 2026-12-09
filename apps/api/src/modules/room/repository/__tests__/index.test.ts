import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import type { Db } from '@core/framework/d1/index.js';
import { RoomQuery } from '@modules/room/query/index.js';
import { RoomRepository } from '../index.js';

// Runs against a real local D1 (workerd SQLite) with the migrations applied, so the guards, the
// unique (room_id, position) index and batch atomicity are the real ones.

let d1: TestD1;
let repo: RoomRepository;

beforeAll(async () => {
  d1 = await createTestD1();
  repo = new RoomRepository(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await resetD1(d1.db);
});

const roomWith = async (...names: string[]): Promise<string> => {
  const room = await repo.create();
  for (const name of names) await repo.addPlayer(room.id, name);
  return room.id;
};

const names = async (roomId: string): Promise<string[]> => {
  const room = await repo.findById(roomId);
  const rows = await d1.db
    .prepare('SELECT position FROM room_players WHERE room_id = ? ORDER BY position')
    .bind(roomId)
    .all<{ position: number }>();
  expect(rows.results.map((row) => row.position)).toEqual(rows.results.map((_, i) => i));
  return room!.players.map((p) => p.name);
};

const startGame = async (roomId: string): Promise<void> => {
  await d1.db.prepare('INSERT INTO games (id, room_id) VALUES (?, ?)').bind('game1', roomId).run();
};

describe('create and findById', () => {
  it('creates an empty room with a 21 character id and a Date', async () => {
    const room = await repo.create();
    expect(room.id).toHaveLength(21);
    expect(room.players).toEqual([]);
    expect(room.gameId).toBeNull();
    expect(room.createdAt).toBeInstanceOf(Date);
    expect(Math.abs(room.createdAt.getTime() - Date.now())).toBeLessThan(60_000);
  });

  it('stores a created room as public', async () => {
    const room = await repo.create();
    const row = await d1.db
      .prepare('SELECT visibility FROM rooms WHERE id = ?')
      .bind(room.id)
      .first();
    expect(row).toEqual({ visibility: 'public' });
  });

  it('returns null for an unknown room', async () => {
    expect(await repo.findById('nope')).toBeNull();
  });

  it('exposes the game id once the room was started', async () => {
    const id = await roomWith('Ana');
    expect((await repo.findById(id))!.gameId).toBeNull();
    await startGame(id);
    expect((await repo.findById(id))!.gameId).toBe('game1');
  });

  it('returns the room with its players ordered by position', async () => {
    const id = await roomWith('Ana', 'Bia', 'Caio');
    const room = await repo.findById(id);
    expect(room!.players.map((p) => p.name)).toEqual(['Ana', 'Bia', 'Caio']);
  });

  it('maps priority to a boolean, notes null to undefined and the timestamp to a Date', async () => {
    const id = await roomWith();
    const added = await repo.addPlayer(id, 'Ana', 'goalkeeper');
    const plain = await repo.addPlayer(id, 'Bia');
    expect(added).toMatchObject({
      ok: true,
      data: { name: 'Ana', notes: 'goalkeeper', priority: false },
    });
    const room = await repo.findById(id);
    const [ana, bia] = room!.players;
    expect(ana!.timestamp).toBeInstanceOf(Date);
    expect(bia!.notes).toBeUndefined();
    expect(plain.ok && plain.data.notes).toBeUndefined();
    await repo.setPriority(id, ana!.id, true);
    expect((await repo.findById(id))!.players[0]!.priority).toBe(true);
  });
});

describe('hasGame', () => {
  it('is false until a game exists for the room', async () => {
    const id = await roomWith();
    expect(await repo.hasGame(id)).toBe(false);
    await startGame(id);
    expect(await repo.hasGame(id)).toBe(true);
  });
});

describe('addPlayer', () => {
  it('assigns positions 0, 1, 2', async () => {
    const id = await roomWith();
    for (const name of ['A', 'B', 'C']) await repo.addPlayer(id, name);
    const rows = await d1.db
      .prepare('SELECT name, position FROM room_players WHERE room_id = ? ORDER BY position')
      .bind(id)
      .all();
    expect(rows.results).toEqual([
      { name: 'A', position: 0 },
      { name: 'B', position: 1 },
      { name: 'C', position: 2 },
    ]);
  });

  it('gives each player a UUID', async () => {
    const id = await roomWith();
    const result = await repo.addPlayer(id, 'A');
    expect(result.ok && result.data.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns room_not_found for an unknown room', async () => {
    expect(await repo.addPlayer('nope', 'A')).toEqual({ ok: false, reason: 'room_not_found' });
  });

  it('returns room_already_started once the room has a game', async () => {
    const id = await roomWith('A');
    await startGame(id);
    expect(await repo.addPlayer(id, 'B')).toEqual({ ok: false, reason: 'room_already_started' });
  });

  it('keeps positions distinct and contiguous when many adds run at once', async () => {
    const id = await roomWith();
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) => repo.addPlayer(id, `P${i}`))
    );
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await names(id)).toHaveLength(12);
  });

  it('retries a unique violation and gives up after three attempts', async () => {
    const id = await roomWith();
    const collision = new Error(
      'D1_ERROR: UNIQUE constraint failed: room_players.room_id, position'
    );
    const first = vi.fn().mockRejectedValueOnce(collision).mockRejectedValueOnce(collision);
    const real = new RoomQuery(d1.db);
    const flaky = new RoomQuery(d1.db);
    let calls = 0;
    flaky.insertPlayerAtEnd = (...args) => {
      calls++;
      if (calls <= 2) return { first } as never;
      return real.insertPlayerAtEnd(...args);
    };
    const retrying = new RoomRepository(d1.db, () => flaky);
    expect(await retrying.addPlayer(id, 'A')).toMatchObject({ ok: true });
    expect(calls).toBe(3);

    const always = vi.fn().mockRejectedValue(collision);
    const hopeless = new RoomQuery(d1.db);
    hopeless.insertPlayerAtEnd = () => ({ first: always }) as never;
    await expect(new RoomRepository(d1.db, () => hopeless).addPlayer(id, 'B')).rejects.toBe(
      collision
    );
    expect(always).toHaveBeenCalledTimes(3);
  });

  it('rethrows an error that is not a unique violation without retrying', async () => {
    const id = await roomWith();
    const boom = new Error('D1_ERROR: database is locked');
    const first = vi.fn().mockRejectedValue(boom);
    const query = new RoomQuery(d1.db);
    query.insertPlayerAtEnd = () => ({ first }) as never;
    await expect(new RoomRepository(d1.db, () => query).addPlayer(id, 'A')).rejects.toBe(boom);
    expect(first).toHaveBeenCalledOnce();
  });

  it('rejects a name over 50 characters through the schema CHECK', async () => {
    const id = await roomWith();
    await expect(repo.addPlayer(id, 'n'.repeat(51))).rejects.toThrow(/CHECK constraint/);
  });
});

describe('removePlayer', () => {
  const idOf = async (roomId: string, name: string): Promise<string> =>
    (await repo.findById(roomId))!.players.find((p) => p.name === name)!.id;

  it.each([
    ['the first', 'A', ['B', 'C', 'D']],
    ['a middle', 'B', ['A', 'C', 'D']],
    ['the last', 'D', ['A', 'B', 'C']],
  ])('removes %s player and keeps positions 0..n-1', async (_label, name, expected) => {
    const id = await roomWith('A', 'B', 'C', 'D');
    expect(await repo.removePlayer(id, await idOf(id, name))).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await names(id)).toEqual(expected);
  });

  it('returns player_not_found for an unknown player and leaves the room alone', async () => {
    const id = await roomWith('A', 'B');
    const unknown = '00000000-0000-0000-0000-000000000000';
    expect(await repo.removePlayer(id, unknown)).toEqual({ ok: false, reason: 'player_not_found' });
    expect(await names(id)).toEqual(['A', 'B']);
  });

  it('does not remove a player that belongs to another room', async () => {
    const id = await roomWith('A', 'B');
    const other = await roomWith('X');
    const result = await repo.removePlayer(other, await idOf(id, 'A'));
    expect(result).toEqual({ ok: false, reason: 'player_not_found' });
    expect(await names(id)).toEqual(['A', 'B']);
  });

  it('returns room_not_found and room_already_started before player_not_found', async () => {
    const unknown = '00000000-0000-0000-0000-000000000000';
    expect(await repo.removePlayer('nope', unknown)).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
    const id = await roomWith('A');
    const playerId = await idOf(id, 'A');
    await startGame(id);
    expect(await repo.removePlayer(id, playerId)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect(await names(id)).toEqual(['A']);
  });

  it('keeps positions contiguous when several removes run at once', async () => {
    const id = await roomWith('A', 'B', 'C', 'D', 'E', 'F');
    const room = await repo.findById(id);
    const doomed = [room!.players[0]!, room!.players[2]!, room!.players[5]!];
    const results = await Promise.all(doomed.map((p) => repo.removePlayer(id, p.id)));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(await names(id)).toEqual(['B', 'D', 'E']);
  });
});

describe('setPriority', () => {
  it('sets and clears the flag and returns the player', async () => {
    const id = await roomWith('A');
    const playerId = (await repo.findById(id))!.players[0]!.id;
    expect(await repo.setPriority(id, playerId, true)).toMatchObject({
      ok: true,
      data: { id: playerId, priority: true },
    });
    expect(await repo.setPriority(id, playerId, false)).toMatchObject({
      ok: true,
      data: { priority: false },
    });
  });

  it('returns player_not_found, room_not_found and room_already_started', async () => {
    const id = await roomWith('A');
    const playerId = (await repo.findById(id))!.players[0]!.id;
    const unknown = '00000000-0000-0000-0000-000000000000';
    expect(await repo.setPriority(id, unknown, true)).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await repo.setPriority('nope', playerId, true)).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
    await startGame(id);
    expect(await repo.setPriority(id, playerId, true)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
  });
});

describe('reorder', () => {
  it.each([
    [0, 3, ['B', 'C', 'D', 'A']],
    [3, 0, ['D', 'A', 'B', 'C']],
    [1, 2, ['A', 'C', 'B', 'D']],
    [2, 1, ['A', 'C', 'B', 'D']],
    [1, 1, ['A', 'B', 'C', 'D']],
  ])('moves %i to %i', async (from, to, expected) => {
    const id = await roomWith('A', 'B', 'C', 'D');
    expect(await repo.reorder(id, from, to)).toEqual({ ok: true, data: undefined });
    expect(await names(id)).toEqual(expected);
  });

  it.each([
    [-1, 1],
    [1, -1],
    [0, 4],
    [4, 0],
    [4, 4],
    [-1, -1],
  ])('returns invalid_indices for %i -> %i and changes nothing', async (from, to) => {
    const id = await roomWith('A', 'B', 'C', 'D');
    expect(await repo.reorder(id, from, to)).toEqual({ ok: false, reason: 'invalid_indices' });
    expect(await names(id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('returns room_not_found and room_already_started before invalid_indices', async () => {
    expect(await repo.reorder('nope', 0, 1)).toEqual({ ok: false, reason: 'room_not_found' });
    expect(await repo.reorder('nope', 1, 1)).toEqual({ ok: false, reason: 'room_not_found' });
    const id = await roomWith('A', 'B');
    await startGame(id);
    expect(await repo.reorder(id, 0, 1)).toEqual({ ok: false, reason: 'room_already_started' });
    expect(await repo.reorder(id, 1, 1)).toEqual({ ok: false, reason: 'room_already_started' });
    expect(await names(id)).toEqual(['A', 'B']);
  });

  it('keeps positions contiguous when reorders run at once', async () => {
    const id = await roomWith('A', 'B', 'C', 'D', 'E');
    const results = await Promise.all([
      repo.reorder(id, 0, 4),
      repo.reorder(id, 3, 1),
      repo.reorder(id, 2, 0),
      repo.reorder(id, 4, 2),
    ]);
    expect(results.every((result) => result.ok)).toBe(true);
    expect([...(await names(id))].sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('keeps positions contiguous when a reorder races with a remove', async () => {
    const id = await roomWith('A', 'B', 'C', 'D');
    const target = (await repo.findById(id))!.players[3]!;
    const [move, removal] = await Promise.all([
      repo.reorder(id, 0, 3),
      repo.removePlayer(id, target.id),
    ]);
    expect(removal.ok).toBe(true);
    // Either order is valid: the move ran first, or it found only three players and was rejected.
    expect(move.ok || move.reason === 'invalid_indices').toBe(true);
    expect(await names(id)).toHaveLength(3);
  });
});

describe('clearPlayers', () => {
  it('removes every player and leaves the room', async () => {
    const id = await roomWith('A', 'B');
    expect(await repo.clearPlayers(id)).toEqual({ ok: true, data: undefined });
    expect((await repo.findById(id))!.players).toEqual([]);
  });

  it('succeeds on an empty room', async () => {
    const id = await roomWith();
    expect(await repo.clearPlayers(id)).toEqual({ ok: true, data: undefined });
  });

  it('returns room_not_found and room_already_started', async () => {
    expect(await repo.clearPlayers('nope')).toEqual({ ok: false, reason: 'room_not_found' });
    const id = await roomWith('A');
    await startGame(id);
    expect(await repo.clearPlayers(id)).toEqual({ ok: false, reason: 'room_already_started' });
    expect(await names(id)).toEqual(['A']);
  });
});

describe('details', () => {
  const full = {
    date: '2026-12-05',
    time: '19:30',
    placeName: 'Quadra do Parque',
    mapUrl: 'https://maps.example.com/q',
    costPerPlayerCents: 12000,
    maxPlayers: 12,
  };
  const empty = {
    date: null,
    time: null,
    placeName: null,
    mapUrl: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  };

  it('gives a new room all-null details', async () => {
    expect((await repo.create()).details).toEqual(empty);
    const id = await roomWith('A');
    expect((await repo.findById(id))!.details).toEqual(empty);
  });

  it('saves details and findById returns them', async () => {
    const id = await roomWith('A');
    expect(await repo.setDetails(id, full)).toEqual({ ok: true, data: full });
    expect((await repo.findById(id))!.details).toEqual(full);
  });

  it('replaces the whole set, so a null clears a field', async () => {
    const id = await roomWith();
    await repo.setDetails(id, full);
    const partial = { ...full, date: null, time: null, mapUrl: null, costPerPlayerCents: null };
    expect(await repo.setDetails(id, partial)).toEqual({ ok: true, data: partial });
    expect((await repo.findById(id))!.details).toEqual(partial);
    await repo.setDetails(id, empty);
    expect((await repo.findById(id))!.details).toEqual(empty);
  });

  it('keeps a zero cost', async () => {
    const id = await roomWith();
    const free = { ...full, costPerPlayerCents: 0 };
    await repo.setDetails(id, free);
    expect((await repo.findById(id))!.details.costPerPlayerCents).toBe(0);
  });

  it('returns room_not_found for an unknown room', async () => {
    expect(await repo.setDetails('nope', full)).toEqual({ ok: false, reason: 'room_not_found' });
  });

  it('returns room_already_started once the room has a game and keeps the stored values', async () => {
    const id = await roomWith('A');
    await repo.setDetails(id, full);
    await startGame(id);
    const changed = { ...full, placeName: 'Outro lugar' };
    expect(await repo.setDetails(id, changed)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect((await repo.findById(id))!.details).toEqual(full);
  });
});

describe('query factory', () => {
  it('builds the query from the injected factory', () => {
    const factory = vi.fn((db: Db) => new RoomQuery(db));
    new RoomRepository(d1.db, factory);
    expect(factory).toHaveBeenCalledWith(d1.db);
  });
});

describe('roles', () => {
  it('stores the role of a new player and lists it with the room', async () => {
    const id = await roomWith();
    const added = await repo.addPlayer(id, 'Ana', undefined, 'defender');
    expect(added).toMatchObject({ ok: true, data: { name: 'Ana', role: 'defender' } });
    await repo.addPlayer(id, 'Bia');
    const room = await repo.findById(id);
    expect(room!.players.map((p) => p.role)).toEqual(['defender', undefined]);
  });

  it('reads rows written before the migration as no role', async () => {
    const id = await roomWith();
    await d1.db
      .prepare(
        "INSERT INTO room_players (id, room_id, name, priority, position) VALUES (?, ?, 'Old', 0, 0)"
      )
      .bind('550e8400-e29b-41d4-a716-446655440000', id)
      .run();
    expect((await repo.findById(id))!.players[0]!.role).toBeUndefined();
  });

  describe('setRole', () => {
    it('sets and clears the role and returns the player', async () => {
      const id = await roomWith('A');
      const playerId = (await repo.findById(id))!.players[0]!.id;
      expect(await repo.setRole(id, playerId, 'attacker')).toMatchObject({
        ok: true,
        data: { id: playerId, role: 'attacker' },
      });
      expect((await repo.findById(id))!.players[0]!.role).toBe('attacker');
      const cleared = await repo.setRole(id, playerId, null);
      expect(cleared).toMatchObject({ ok: true, data: { id: playerId } });
      expect(cleared.ok && cleared.data.role).toBeUndefined();
    });

    it('returns player_not_found, room_not_found and room_already_started', async () => {
      const id = await roomWith('A');
      const playerId = (await repo.findById(id))!.players[0]!.id;
      const unknown = '00000000-0000-0000-0000-000000000000';
      expect(await repo.setRole(id, unknown, 'defender')).toEqual({
        ok: false,
        reason: 'player_not_found',
      });
      expect(await repo.setRole('nope', playerId, 'defender')).toEqual({
        ok: false,
        reason: 'room_not_found',
      });
      await startGame(id);
      expect(await repo.setRole(id, playerId, 'defender')).toEqual({
        ok: false,
        reason: 'room_already_started',
      });
    });
  });
});

describe('createWithPlayers', () => {
  const details = {
    time: '20:00',
    placeName: 'Quadra',
    mapUrl: null,
    costPerPlayerCents: 1000,
    maxPlayers: 12,
  };

  it('creates a public room with its details, players in order and their roles', async () => {
    const created = await repo.createWithPlayers({
      players: [
        { name: 'Ana', role: 'goalkeeper' },
        { name: 'Bia', role: null },
        { name: 'Caio', role: 'attacker' },
      ],
      details,
    });
    expect(created.roomId).toHaveLength(21);
    expect(created.playerIds).toHaveLength(3);
    expect(new Set(created.playerIds).size).toBe(3);

    const room = await repo.findById(created.roomId);
    expect(room!.players.map((p) => [p.id, p.name, p.role])).toEqual([
      [created.playerIds[0], 'Ana', 'goalkeeper'],
      [created.playerIds[1], 'Bia', undefined],
      [created.playerIds[2], 'Caio', 'attacker'],
    ]);
    expect(room!.details).toEqual({
      date: null,
      time: '20:00',
      placeName: 'Quadra',
      mapUrl: null,
      costPerPlayerCents: 1000,
      maxPlayers: 12,
    });
    const row = await d1.db
      .prepare('SELECT visibility FROM rooms WHERE id = ?')
      .bind(created.roomId)
      .first();
    expect(row).toEqual({ visibility: 'public' });
  });

  it('stores the ratings and NULL for players without one, and never returns them', async () => {
    const created = await repo.createWithPlayers({
      players: [
        { name: 'Ana', role: null, ratingTenths: 85 },
        { name: 'Bia', role: null, ratingTenths: null },
        { name: 'Caio', role: null },
      ],
      details,
    });
    const rows = await d1.db
      .prepare('SELECT rating_tenths FROM room_players WHERE room_id = ? ORDER BY position')
      .bind(created.roomId)
      .all();
    expect(rows.results).toEqual([
      { rating_tenths: 85 },
      { rating_tenths: null },
      { rating_tenths: null },
    ]);
    const room = await repo.findById(created.roomId);
    expect(JSON.stringify(room)).not.toMatch(/rating/i);
  });

  it('stores the priority star for the players that ask for it and none for the rest', async () => {
    const created = await repo.createWithPlayers({
      players: [
        { name: 'Ana', role: null, priority: true },
        { name: 'Bia', role: null, priority: false },
        { name: 'Caio', role: null },
      ],
      details,
    });
    const room = await repo.findById(created.roomId);
    expect(room!.players.map((p) => [p.name, p.priority])).toEqual([
      ['Ana', true],
      ['Bia', false],
      ['Caio', false],
    ]);
  });

  it('adds a guest to a rated room without a rating', async () => {
    const created = await repo.createWithPlayers({
      players: [{ name: 'Ana', role: null, ratingTenths: 85 }],
      details,
    });
    const added = await repo.addPlayer(created.roomId, 'Guest');
    expect(JSON.stringify(added)).not.toMatch(/rating/i);
    const row = await d1.db
      .prepare('SELECT rating_tenths FROM room_players WHERE name = ?')
      .bind('Guest')
      .first();
    expect(row).toEqual({ rating_tenths: null });
  });

  it('creates an empty room', async () => {
    const created = await repo.createWithPlayers({ players: [], details });
    expect(created.playerIds).toEqual([]);
    expect((await repo.findById(created.roomId))!.players).toEqual([]);
  });

  it('runs one batch, and a failing player leaves no room behind', async () => {
    const batches: number[] = [];
    const spy: Db = {
      prepare: (sql) => d1.db.prepare(sql),
      batch: (statements) => {
        batches.push(statements.length);
        return d1.db.batch(statements);
      },
    };
    await new RoomRepository(spy).createWithPlayers({
      players: [{ name: 'Ana', role: null }],
      details,
    });
    expect(batches).toEqual([2]);

    const before = await d1.db.prepare('SELECT COUNT(*) AS n FROM rooms').first<{ n: number }>();
    await expect(
      repo.createWithPlayers({
        players: [{ name: 'x'.repeat(5000), role: 'wizard' as never }],
        details,
      })
    ).rejects.toThrow();
    const after = await d1.db.prepare('SELECT COUNT(*) AS n FROM rooms').first<{ n: number }>();
    expect(after!.n).toBe(before!.n);
  });
});
