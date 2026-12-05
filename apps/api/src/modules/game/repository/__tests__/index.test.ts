import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import type { Db } from '@core/framework/d1/index.js';
import type { Player, PlayerRole } from '@futmeet/shared/types';
import { GameQuery } from '@modules/game/query/index.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { GameRepository } from '../index.js';

// Runs against a real local D1 (workerd SQLite) with the migrations applied.

let d1: TestD1;
let repo: GameRepository;
let rooms: RoomRepository;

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

const gameWith = async (...names: string[]): Promise<string> => {
  const game = await repo.create();
  for (const name of names) await repo.addPlayer(game.id, name);
  return game.id;
};

const names = async (gameId: string): Promise<string[]> => {
  const rows = await d1.db
    .prepare('SELECT position FROM game_players WHERE game_id = ? ORDER BY position')
    .bind(gameId)
    .all<{ position: number }>();
  expect(rows.results.map((row) => row.position)).toEqual(rows.results.map((_, i) => i));
  return (await repo.findById(gameId))!.players.map((p) => p.name);
};

const player = (name: string, priority = false, notes?: string, role?: PlayerRole): Player => ({
  id: 'ignored',
  name,
  priority,
  notes,
  role,
  timestamp: new Date(),
});

describe('create and findById', () => {
  it('creates a standalone game in setup with two teams to be', async () => {
    const game = await repo.create();
    expect(game).toMatchObject({
      roomId: null,
      players: [],
      teamCount: 2,
      gameStatus: 'setup',
      teams: [],
    });
    expect(game.id).toHaveLength(21);
    expect(game.createdAt).toBeInstanceOf(Date);
  });

  it('creates a game for a room', async () => {
    const room = await rooms.create();
    expect((await repo.create(room.id)).roomId).toBe(room.id);
  });

  it('returns null for an unknown game', async () => {
    expect(await repo.findById('nope')).toBeNull();
  });

  it('returns players in position order with the boolean priority and Date timestamp', async () => {
    const id = await gameWith('Ana', 'Bia');
    const found = await repo.findById(id);
    expect(found!.players.map((p) => p.name)).toEqual(['Ana', 'Bia']);
    expect(found!.players[0]).toMatchObject({ priority: false, notes: undefined });
    expect(found!.players[0]!.timestamp).toBeInstanceOf(Date);
  });
});

describe('player roles', () => {
  it('copies every role from the room into the game and keeps null as no role', async () => {
    const room = await rooms.create();
    for (const [name, role] of [
      ['Ana', 'defender'],
      ['Bia', undefined],
      ['Caio', 'attacker'],
      ['Davi', 'goalkeeper'],
    ] as const) {
      await rooms.addPlayer(room.id, name, undefined, role);
    }
    const roomPlayers = (await rooms.findById(room.id))!.players;
    const result = await repo.createFromRoom(room.id, roomPlayers);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = await repo.findById(result.data.id);
    expect(stored!.players.map((p) => p.role)).toEqual([
      'defender',
      undefined,
      'attacker',
      'goalkeeper',
    ]);
  });

  it('adds a player with a role and without one', async () => {
    const id = await gameWith();
    expect(await repo.addPlayer(id, 'Ana', undefined, 'midfielder')).toMatchObject({
      role: 'midfielder',
    });
    expect((await repo.addPlayer(id, 'Bia')).role).toBeUndefined();
  });

  it('sets and clears the role, or returns null for an unknown player', async () => {
    const id = await gameWith('A');
    const playerId = (await repo.findById(id))!.players[0]!.id;
    expect(await repo.setRole(id, playerId, 'attacker')).toMatchObject({
      id: playerId,
      role: 'attacker',
    });
    expect((await repo.findById(id))!.players[0]!.role).toBe('attacker');
    expect((await repo.setRole(id, playerId, null))!.role).toBeUndefined();
    expect(await repo.setRole(id, '00000000-0000-0000-0000-000000000000', 'defender')).toBeNull();
  });

  it('keeps goalkeepers out of the teams and sizes the teams from the other players', async () => {
    const id = await gameWith();
    await repo.addPlayer(id, 'G1', undefined, 'goalkeeper');
    await repo.addPlayer(id, 'G2', undefined, 'goalkeeper');
    for (let i = 0; i < 5; i++) await repo.addPlayer(id, `P${i}`);
    for (let run = 0; run < 5; run++) {
      const sorted = await repo.sort(id);
      expect(sorted!.teams.map((t) => t.players.length)).toEqual([3, 2]);
      expect(sorted!.teams.flatMap((t) => t.players).some((p) => p.role === 'goalkeeper')).toBe(
        false
      );
    }
    const stored = await repo.findById(id);
    expect(stored!.players).toHaveLength(7);
    expect(stored!.teams.flatMap((t) => t.players)).toHaveLength(5);
    const rows = await d1.db
      .prepare('SELECT COUNT(*) AS n FROM team_players')
      .first<{ n: number }>();
    expect(rows!.n).toBe(5);
  });

  it('sorts a game that only has goalkeepers into empty teams', async () => {
    const id = await gameWith();
    await repo.addPlayer(id, 'G1', undefined, 'goalkeeper');
    const sorted = await repo.sort(id);
    expect(sorted!.teams.map((t) => t.players.length)).toEqual([0, 0]);
  });

  it('leaves a player who became a goalkeeper out of the next sort', async () => {
    const id = await gameWith('A', 'B', 'C', 'D');
    await repo.sort(id);
    const players = (await repo.findById(id))!.players;
    await repo.setRole(id, players[0]!.id, 'goalkeeper');
    const sorted = await repo.sort(id);
    expect(sorted!.teams.flatMap((t) => t.players.map((p) => p.name)).sort()).toEqual([
      'B',
      'C',
      'D',
    ]);
  });

  it('sorts a game with roles into teams with each role within one and the sizes kept', async () => {
    const id = await gameWith();
    const roles = ['defender', 'midfielder', 'attacker'] as const;
    for (let i = 0; i < 9; i++) await repo.addPlayer(id, `P${i}`, undefined, roles[i % 3]);
    for (let run = 0; run < 10; run++) {
      const sorted = await repo.sort(id);
      expect(sorted!.teams.map((t) => t.players.length)).toEqual([5, 4]);
      for (const role of roles) {
        const [a, b] = sorted!.teams.map((t) => t.players.filter((p) => p.role === role).length);
        expect(Math.abs(a! - b!)).toBeLessThanOrEqual(1);
      }
    }
    const stored = await repo.findById(id);
    expect(stored!.teams.flatMap((t) => t.players).every((p) => p.role !== undefined)).toBe(true);
  });
});

describe('createFromRoom', () => {
  const roomWith = async (...players: Player[]): Promise<string> => {
    const room = await rooms.create();
    for (const p of players) await rooms.addPlayer(room.id, p.name, p.notes, p.role);
    return room.id;
  };

  it('creates the game with the players in order, with fresh ids', async () => {
    const roomId = await roomWith(player('Ana', true, 'gk'), player('Bia'), player('Caio'));
    const room = await rooms.findById(roomId);
    const withFlags = room!.players.map((p, i) => ({ ...p, priority: i === 0 }));
    const result = await repo.createFromRoom(roomId, withFlags);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toMatchObject({ roomId, teamCount: 2, gameStatus: 'setup', teams: [] });
    const stored = await repo.findById(result.data.id);
    expect(stored!.players.map((p) => [p.name, p.priority])).toEqual([
      ['Ana', true],
      ['Bia', false],
      ['Caio', false],
    ]);
    expect(stored!.players.map((p) => p.id)).not.toContain(withFlags[0]!.id);
  });

  it('creates a game for an empty room', async () => {
    const roomId = await roomWith();
    const result = await repo.createFromRoom(roomId, []);
    expect(result).toMatchObject({ ok: true, data: { players: [] } });
  });

  it('returns room_not_found and writes nothing', async () => {
    expect(await repo.createFromRoom('nope', [player('Ana')])).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
    expect((await d1.db.prepare('SELECT COUNT(*) AS n FROM games').first<{ n: number }>())!.n).toBe(
      0
    );
    expect(
      (await d1.db.prepare('SELECT COUNT(*) AS n FROM game_players').first<{ n: number }>())!.n
    ).toBe(0);
  });

  it('returns room_already_started when the room has a game, and adds no players', async () => {
    const roomId = await roomWith(player('Ana'));
    await repo.createFromRoom(roomId, [player('Ana')]);
    expect(await repo.createFromRoom(roomId, [player('Bia')])).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect(
      (await d1.db.prepare('SELECT COUNT(*) AS n FROM game_players').first<{ n: number }>())!.n
    ).toBe(1);
  });

  it('is atomic: a failing player insert leaves no game row', async () => {
    const roomId = await roomWith();
    const tooLong = player('n'.repeat(51));
    await expect(repo.createFromRoom(roomId, [player('Ana'), tooLong])).rejects.toThrow(
      /CHECK constraint/
    );
    expect((await d1.db.prepare('SELECT COUNT(*) AS n FROM games').first<{ n: number }>())!.n).toBe(
      0
    );
    expect(
      (await d1.db.prepare('SELECT COUNT(*) AS n FROM game_players').first<{ n: number }>())!.n
    ).toBe(0);
    expect(await rooms.hasGame(roomId)).toBe(false);
  });

  it('lets only one of two concurrent calls win', async () => {
    const roomId = await roomWith(player('Ana'));
    const results = await Promise.all([
      repo.createFromRoom(roomId, [player('Ana')]),
      repo.createFromRoom(roomId, [player('Ana')]),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
  });
});

describe('details', () => {
  const details = {
    date: '2026-12-05',
    time: '19:30',
    placeName: 'Quadra do Parque',
    mapUrl: null,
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

  it('returns the room details on the started game, findById, findByRoomId, setTeamCount and sort', async () => {
    const room = await rooms.create();
    await rooms.addPlayer(room.id, 'Ana');
    await rooms.setDetails(room.id, details);
    const current = await rooms.findById(room.id);
    const result = await repo.createFromRoom(room.id, current!.players);
    expect(result.ok && result.data.details).toEqual(details);
    const id = result.ok ? result.data.id : '';
    expect((await repo.findById(id))!.details).toEqual(details);
    expect((await repo.findByRoomId(room.id))!.details).toEqual(details);
    expect((await repo.setTeamCount(id, 3))!.details).toEqual(details);
    expect((await repo.sort(id))!.details).toEqual(details);
  });

  it('gives a room without details all-null details', async () => {
    const room = await rooms.create();
    const result = await repo.createFromRoom(room.id, []);
    expect(result.ok && result.data.details).toEqual(empty);
    expect((await repo.findById(result.ok ? result.data.id : ''))!.details).toEqual(empty);
  });

  it('gives a game without a room all-null details', async () => {
    const game = await repo.create();
    expect(game.details).toEqual(empty);
    expect((await repo.findById(game.id))!.details).toEqual(empty);
  });
});

describe('findByRoomId', () => {
  it('returns the game started from the room, with its players', async () => {
    const room = await rooms.create();
    await rooms.addPlayer(room.id, 'Ana');
    const started = await repo.createFromRoom(room.id, (await rooms.findById(room.id))!.players);
    if (!started.ok) throw new Error('expected the game to start');
    const found = await repo.findByRoomId(room.id);
    expect(found!.id).toBe(started.data.id);
    expect(found!.players.map((p) => p.name)).toEqual(['Ana']);
  });

  it('returns null when the room has no game or does not exist', async () => {
    const room = await rooms.create();
    expect(await repo.findByRoomId(room.id)).toBeNull();
    expect(await repo.findByRoomId('nope')).toBeNull();
  });
});

describe('addPlayer', () => {
  it('appends with the next position and stores notes', async () => {
    const id = await gameWith('A');
    const added = await repo.addPlayer(id, 'B', 'note');
    expect(added).toMatchObject({ name: 'B', notes: 'note', priority: false });
    expect(await names(id)).toEqual(['A', 'B']);
  });

  it('keeps positions distinct when many adds run at once', async () => {
    const id = await gameWith();
    await Promise.all(Array.from({ length: 12 }, (_, i) => repo.addPlayer(id, `P${i}`)));
    expect(await names(id)).toHaveLength(12);
  });

  it('fails on a missing game through the foreign key', async () => {
    await expect(repo.addPlayer('nope', 'A')).rejects.toThrow(/FOREIGN KEY/);
  });

  it('retries a unique violation and rethrows after three attempts', async () => {
    const id = await gameWith();
    const collision = new Error(
      'D1_ERROR: UNIQUE constraint failed: game_players.game_id, position'
    );
    const always = vi.fn().mockRejectedValue(collision);
    const query = new GameQuery(d1.db);
    query.insertPlayerAtEnd = () => ({ first: always }) as never;
    await expect(new GameRepository(d1.db, () => query).addPlayer(id, 'A')).rejects.toBe(collision);
    expect(always).toHaveBeenCalledTimes(3);
  });

  it('rethrows other errors at once', async () => {
    const id = await gameWith();
    const boom = new Error('D1_ERROR: database is locked');
    const first = vi.fn().mockRejectedValue(boom);
    const query = new GameQuery(d1.db);
    query.insertPlayerAtEnd = () => ({ first }) as never;
    await expect(new GameRepository(d1.db, () => query).addPlayer(id, 'A')).rejects.toBe(boom);
    expect(first).toHaveBeenCalledOnce();
  });
});

describe('removePlayer', () => {
  const idOf = async (gameId: string, name: string): Promise<string> =>
    (await repo.findById(gameId))!.players.find((p) => p.name === name)!.id;

  it.each([
    ['the first', 'A', ['B', 'C', 'D']],
    ['a middle', 'C', ['A', 'B', 'D']],
    ['the last', 'D', ['A', 'B', 'C']],
  ])('removes %s player and keeps positions 0..n-1', async (_label, name, expected) => {
    const id = await gameWith('A', 'B', 'C', 'D');
    expect(await repo.removePlayer(id, await idOf(id, name))).toBe(true);
    expect(await names(id)).toEqual(expected);
  });

  it('returns false for an unknown player', async () => {
    const id = await gameWith('A');
    expect(await repo.removePlayer(id, '00000000-0000-0000-0000-000000000000')).toBe(false);
    expect(await names(id)).toEqual(['A']);
  });

  it('does not remove a player of another game', async () => {
    const id = await gameWith('A');
    const other = await gameWith('X');
    expect(await repo.removePlayer(other, await idOf(id, 'A'))).toBe(false);
  });
});

describe('setPriority', () => {
  it('sets the flag and returns the player, or null when the player is unknown', async () => {
    const id = await gameWith('A');
    const playerId = (await repo.findById(id))!.players[0]!.id;
    expect(await repo.setPriority(id, playerId, true)).toMatchObject({
      id: playerId,
      priority: true,
    });
    expect((await repo.findById(id))!.players[0]!.priority).toBe(true);
    expect(await repo.setPriority(id, playerId, false)).toMatchObject({ priority: false });
    expect(await repo.setPriority(id, '00000000-0000-0000-0000-000000000000', true)).toBeNull();
  });
});

describe('sort and the list order', () => {
  const placeOf = (teams: { players: Player[] }[], name: string): number =>
    teams.findIndex((t) => t.players.some((p) => p.name === name));

  it('keeps the last players of the list in the last team on every sort', async () => {
    const id = await gameWith('1', '2', '3', '4', '5', '6', '7');
    await repo.setTeamCount(id, 3);
    for (let run = 0; run < 8; run++) {
      const sorted = await repo.sort(id, 3);
      expect(sorted!.teams.map((t) => t.players.length)).toEqual([3, 3, 1]);
      expect(placeOf(sorted!.teams, '7')).toBe(2);
    }
  });

  it('puts a player moved to the top of the list in the first match on the next sort', async () => {
    const id = await gameWith('1', '2', '3', '4', '5', '6', '7');
    await repo.setTeamCount(id, 3);
    await repo.reorder(id, 6, 0);
    for (let run = 0; run < 8; run++) {
      const sorted = await repo.sort(id, 3);
      expect(placeOf(sorted!.teams, '7')).toBeLessThanOrEqual(1);
      expect(placeOf(sorted!.teams, '6')).toBe(2);
    }
  });
});

describe('reorder', () => {
  it.each([
    [0, 3, ['B', 'C', 'D', 'A']],
    [3, 0, ['D', 'A', 'B', 'C']],
    [1, 2, ['A', 'C', 'B', 'D']],
    [2, 2, ['A', 'B', 'C', 'D']],
  ])('moves %i to %i', async (from, to, expected) => {
    const id = await gameWith('A', 'B', 'C', 'D');
    expect(await repo.reorder(id, from, to)).toBe(true);
    expect(await names(id)).toEqual(expected);
  });

  it.each([
    [-1, 1],
    [1, -1],
    [0, 4],
    [4, 0],
    [4, 4],
  ])('returns false for %i -> %i and changes nothing', async (from, to) => {
    const id = await gameWith('A', 'B', 'C', 'D');
    expect(await repo.reorder(id, from, to)).toBe(false);
    expect(await names(id)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('keeps positions contiguous when reorders run at once', async () => {
    const id = await gameWith('A', 'B', 'C', 'D', 'E');
    const results = await Promise.all([
      repo.reorder(id, 0, 4),
      repo.reorder(id, 3, 1),
      repo.reorder(id, 2, 0),
    ]);
    expect(results).toEqual([true, true, true]);
    expect([...(await names(id))].sort()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });
});

describe('setTeamCount', () => {
  it('updates the count and returns the game with players and teams', async () => {
    const id = await gameWith('A', 'B', 'C', 'D');
    const game = await repo.setTeamCount(id, 3);
    expect(game).toMatchObject({ id, teamCount: 3, teams: [] });
    expect(game!.players).toHaveLength(4);
    expect((await repo.findById(id))!.teamCount).toBe(3);
  });

  it('returns null for an unknown game', async () => {
    expect(await repo.setTeamCount('nope', 3)).toBeNull();
  });

  it('rejects a count outside 2..10 through the schema CHECK', async () => {
    const id = await gameWith('A');
    await expect(repo.setTeamCount(id, 11)).rejects.toThrow(/CHECK constraint/);
  });
});

describe('sort', () => {
  it('persists the teams, marks the game complete and returns what findById reads back', async () => {
    const id = await gameWith('A', 'B', 'C', 'D');
    const sorted = await repo.sort(id);
    expect(sorted!.gameStatus).toBe('complete');
    expect(sorted!.teams).toHaveLength(2);
    const stored = await repo.findById(id);
    expect(stored!.gameStatus).toBe('complete');
    expect(stored!.teams.map((t) => t.name)).toEqual(sorted!.teams.map((t) => t.name));
    expect(stored!.teams.map((t) => t.players.length)).toEqual([2, 2]);
    const assigned = stored!.teams.flatMap((t) => t.players.map((p) => p.name)).sort();
    expect(assigned).toEqual(['A', 'B', 'C', 'D']);
    expect(sorted!.teams.map((t) => t.id)).toEqual(stored!.teams.map((t) => t.id));
  });

  it('fills teams of playersPerTeam one after another when it needs exactly the team count', async () => {
    const id = await gameWith('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J');
    await repo.setTeamCount(id, 3);
    const sorted = await repo.sort(id, 4);
    expect(sorted!.teams.map((t) => t.players.length)).toEqual([4, 4, 2]);
    const stored = await repo.findById(id);
    expect(stored!.teams.map((t) => t.players.length)).toEqual([4, 4, 2]);
  });

  it('splits evenly when playersPerTeam does not match the team count', async () => {
    const id = await gameWith('A', 'B', 'C', 'D', 'E');
    const sorted = await repo.sort(id, 6);
    expect(sorted!.teams.map((t) => t.players.length)).toEqual([3, 2]);
  });

  it('replaces the teams on a second sort and after a team count change', async () => {
    const id = await gameWith('A', 'B', 'C', 'D', 'E', 'F');
    const first = await repo.sort(id);
    await repo.setTeamCount(id, 3);
    const second = await repo.sort(id);
    expect(second!.teams).toHaveLength(3);
    const stored = await repo.findById(id);
    expect(stored!.teams).toHaveLength(3);
    expect(stored!.teams.map((t) => t.id)).not.toContain(first!.teams[0]!.id);
    expect(
      (await d1.db.prepare('SELECT COUNT(*) AS n FROM team_players').first<{ n: number }>())!.n
    ).toBe(6);
  });

  it('returns null for an unknown game', async () => {
    expect(await repo.sort('nope')).toBeNull();
  });

  it('sorts a game without players into empty teams', async () => {
    const id = await gameWith();
    const sorted = await repo.sort(id);
    expect(sorted!.gameStatus).toBe('complete');
  });

  it('rolls back the whole batch when it fails, keeping the previous teams', async () => {
    const id = await gameWith('A', 'B', 'C', 'D');
    const before = await repo.sort(id);
    const query = new GameQuery(d1.db);
    query.updateGameStatus = () =>
      d1.db.prepare('UPDATE games SET game_status = ? WHERE id = ?').bind('bogus', id);
    await expect(new GameRepository(d1.db, () => query).sort(id)).rejects.toThrow(
      /CHECK constraint/
    );
    const after = await repo.findById(id);
    expect(after!.teams.map((t) => t.id)).toEqual(before!.teams.map((t) => t.id));
  });

  it('two concurrent sorts leave one complete set of teams', async () => {
    const id = await gameWith('A', 'B', 'C', 'D');
    await Promise.all([repo.sort(id), repo.sort(id)]);
    const stored = await repo.findById(id);
    expect(stored!.teams).toHaveLength(2);
    expect(stored!.teams.flatMap((t) => t.players)).toHaveLength(4);
  });
});

describe('query factory', () => {
  it('builds the query from the injected factory', () => {
    const factory = vi.fn((db: Db) => new GameQuery(db));
    new GameRepository(d1.db, factory);
    expect(factory).toHaveBeenCalledWith(d1.db);
  });
});
