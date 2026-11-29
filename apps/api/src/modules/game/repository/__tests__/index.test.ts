import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stmt } from '@core/framework/d1/index.js';
import {
  createTestDatabase,
  positionsOf,
  rows,
  type TestDatabase,
} from '@core/framework/d1/__tests__/testDatabase.js';
import type { Player } from '@futmeet/shared/types';
import { GameNotFound } from '@modules/game/error/index.js';
import { GameQuery } from '@modules/game/query/index.js';
import { GameRepository } from '@modules/game/repository/index.js';

let database: TestDatabase;
let repo: GameRepository;

beforeEach(() => {
  database = createTestDatabase();
  repo = new GameRepository(database.db);
});

afterEach(() => database.d1.close());

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
const ROOM = 'r'.repeat(21);

const addRoom = async (id = ROOM): Promise<string> => {
  await database.db.run(stmt('INSERT INTO rooms (id) VALUES (?1)', id));
  return id;
};

const player = (name: string, extra: Partial<Player> = {}): Player => ({
  id: `room-player-${name}`,
  name,
  priority: false,
  timestamp: new Date(0),
  ...extra,
});

const positions = (gameId: string): Promise<number[]> =>
  positionsOf(database, 'game_players', 'game_id', gameId);

const names = async (gameId: string): Promise<string[]> =>
  ((await repo.findById(gameId))?.players ?? []).map((p) => p.name);

const seed = async (count: number): Promise<{ gameId: string; ids: string[] }> => {
  const game = await repo.create();
  const ids: string[] = [];
  for (let i = 0; i < count; i++) ids.push((await repo.addPlayer(game.id, `P${i}`)).id);
  return { gameId: game.id, ids };
};

describe('GameRepository.create and findById', () => {
  it('creates a standalone game in setup with two teams to be and no players', async () => {
    const game = await repo.create();
    expect(game).toEqual({
      id: expect.stringMatching(/^[\w-]{21}$/),
      roomId: null,
      players: [],
      teamCount: 2,
      gameStatus: 'setup',
      teams: [],
      createdAt: expect.any(Date),
    });
    expect(await repo.findById(game.id)).toEqual(game);
  });

  it('links a game to its room', async () => {
    const roomId = await addRoom();
    expect((await repo.create(roomId)).roomId).toBe(roomId);
  });

  it('returns null for an unknown game', async () => {
    expect(await repo.findById('missing')).toBeNull();
  });

  it('serializes createdAt and player timestamps as ISO strings', async () => {
    const { gameId } = await seed(1);
    const json = JSON.parse(JSON.stringify(await repo.findById(gameId)));
    expect(json.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(json.players[0].timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  });
});

describe('GameRepository.createFromRoom', () => {
  it('creates the game and copies the players in order with priority and notes', async () => {
    const roomId = await addRoom();
    const players = [
      player('Ana', { priority: true, notes: 'say "hi" ç' }),
      player('Bia'),
      player('Caio', { notes: 'late' }),
    ];

    const result = await repo.createFromRoom(roomId, players);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toMatchObject({ roomId, teamCount: 2, gameStatus: 'setup', teams: [] });
    expect(result.data.players).toEqual(players);

    const stored = await repo.findById(result.data.id);
    expect(stored?.players.map((p) => [p.name, p.priority, p.notes])).toEqual([
      ['Ana', true, 'say "hi" ç'],
      ['Bia', false, undefined],
      ['Caio', false, 'late'],
    ]);
    expect(stored?.players.map((p) => p.id)).not.toContain('room-player-Ana');
    expect(await positions(result.data.id)).toEqual([0, 1, 2]);
  });

  it('creates an empty game for an empty room', async () => {
    const roomId = await addRoom();
    const result = await repo.createFromRoom(roomId, []);
    expect(result.ok).toBe(true);
    if (result.ok) expect(await positions(result.data.id)).toEqual([]);
  });

  it('copes with more players than D1 allows bound parameters in one statement', async () => {
    const roomId = await addRoom();
    const players = range(150).map((i) => player(`P${i}`));
    const result = await repo.createFromRoom(roomId, players);
    expect(result.ok).toBe(true);
    if (result.ok) expect(await positions(result.data.id)).toEqual(range(150));
  });

  it('answers room_not_found and writes nothing', async () => {
    expect(await repo.createFromRoom('missing', [player('Ana')])).toEqual({
      ok: false,
      reason: 'room_not_found',
    });
    expect(await rows(database, 'SELECT id FROM games')).toEqual([]);
    expect(await rows(database, 'SELECT id FROM game_players')).toEqual([]);
  });

  it('answers room_already_started the second time and keeps the first game intact', async () => {
    const roomId = await addRoom();
    const first = await repo.createFromRoom(roomId, [player('Ana')]);
    expect(await repo.createFromRoom(roomId, [player('Bia')])).toEqual({
      ok: false,
      reason: 'room_already_started',
    });
    expect(await rows(database, 'SELECT id FROM games')).toHaveLength(1);
    if (first.ok) expect(await names(first.data.id)).toEqual(['Ana']);
  });

  it('rolls everything back when one player violates a constraint', async () => {
    const roomId = await addRoom();
    await expect(
      repo.createFromRoom(roomId, [player('Ana'), player('x'.repeat(60))])
    ).rejects.toThrow();
    expect(await rows(database, 'SELECT id FROM games')).toEqual([]);
    expect(await rows(database, 'SELECT id FROM game_players')).toEqual([]);
    expect((await repo.createFromRoom(roomId, [player('Ana')])).ok).toBe(true);
  });

  it('lets exactly one of several parallel starts win', async () => {
    const roomId = await addRoom();
    const results = await Promise.all(
      range(10).map((i) => repo.createFromRoom(roomId, [player(`P${i}`)]))
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual(
      Array.from({ length: 9 }, () => ({ ok: false, reason: 'room_already_started' }))
    );
    expect(await rows(database, 'SELECT id FROM games')).toHaveLength(1);
    expect(await rows(database, 'SELECT id FROM game_players')).toHaveLength(1);
  });
});

describe('GameRepository.addPlayer', () => {
  it('appends at the next position with priority off', async () => {
    const game = await repo.create();
    const first = await repo.addPlayer(game.id, 'Ana', 'gk');
    await repo.addPlayer(game.id, 'Bia');
    expect(first).toMatchObject({ name: 'Ana', notes: 'gk', priority: false });
    expect(await positions(game.id)).toEqual([0, 1]);
  });

  it('throws GameNotFound when the game does not exist', async () => {
    await expect(repo.addPlayer('missing', 'Ana')).rejects.toBeInstanceOf(GameNotFound);
  });

  it('gives parallel adds distinct, gap-free positions', async () => {
    const game = await repo.create();
    await Promise.all(range(40).map((i) => repo.addPlayer(game.id, `P${i}`)));
    expect(await positions(game.id)).toEqual(range(40));
  });

  it('retries a position clash and gives up after three attempts', async () => {
    const clash = new Error('D1_ERROR: UNIQUE constraint failed: game_players.game_id');
    let calls = 0;
    const flaky = new GameRepository(database.db, (db) => {
      const real = new GameQuery(db);
      real.insertPlayer = async (...args) => {
        if (++calls < 3) throw clash;
        return GameQuery.prototype.insertPlayer.apply(real, args);
      };
      return real;
    });
    const game = await repo.create();
    expect(await flaky.addPlayer(game.id, 'Ana')).toMatchObject({ name: 'Ana' });
    expect(calls).toBe(3);

    const broken = new GameRepository(database.db, (db) => {
      const real = new GameQuery(db);
      real.insertPlayer = async () => {
        throw clash;
      };
      return real;
    });
    await expect(broken.addPlayer(game.id, 'Bia')).rejects.toBe(clash);
  });
});

describe('GameRepository.removePlayer', () => {
  it.each([
    ['first', 0],
    ['middle', 2],
    ['last', 4],
  ])('removes the %s player and keeps positions contiguous', async (_label, index) => {
    const { gameId, ids } = await seed(5);
    expect(await repo.removePlayer(gameId, ids[index]!)).toBe(true);
    expect(await names(gameId)).toEqual(
      ['P0', 'P1', 'P2', 'P3', 'P4'].filter((_, i) => i !== index)
    );
    expect(await positions(gameId)).toEqual([0, 1, 2, 3]);
  });

  it('survives a layout where rowid order differs from position order', async () => {
    const { gameId, ids } = await seed(6);
    await repo.reorder(gameId, 5, 0);
    await repo.reorder(gameId, 3, 1);
    expect(await repo.removePlayer(gameId, ids[1]!)).toBe(true);
    expect(await positions(gameId)).toEqual([0, 1, 2, 3, 4]);
  });

  it('returns false for an unknown player or one from another game', async () => {
    const a = await seed(2);
    const b = await seed(2);
    expect(await repo.removePlayer(a.gameId, 'nobody')).toBe(false);
    expect(await repo.removePlayer(a.gameId, b.ids[0]!)).toBe(false);
    expect(await positions(a.gameId)).toEqual([0, 1]);
    expect(await positions(b.gameId)).toEqual([0, 1]);
  });

  it('keeps positions contiguous when removals run in parallel', async () => {
    const { gameId, ids } = await seed(20);
    const doomed = ids.filter((_, i) => i % 2 === 0);
    const results = await Promise.all(doomed.map((id) => repo.removePlayer(gameId, id)));
    expect(results.every(Boolean)).toBe(true);
    expect(await positions(gameId)).toEqual(range(10));
  });
});

describe('GameRepository.setPriority', () => {
  it('updates the flag and returns the player, or null when it is not in the game', async () => {
    const { gameId, ids } = await seed(2);
    expect(await repo.setPriority(gameId, ids[0]!, true)).toMatchObject({
      id: ids[0],
      priority: true,
    });
    expect(await repo.setPriority(gameId, 'nobody', true)).toBeNull();
    expect(await repo.setPriority('missing', ids[0]!, true)).toBeNull();
  });
});

describe('GameRepository.reorder', () => {
  it('matches Array#splice for every pair of indices', async () => {
    const count = 4;
    for (let from = 0; from < count; from++) {
      for (let to = 0; to < count; to++) {
        const { gameId } = await seed(count);
        const expected = range(count).map((i) => `P${i}`);
        expected.splice(to, 0, expected.splice(from, 1)[0]!);
        expect(await repo.reorder(gameId, from, to)).toBe(true);
        expect(await names(gameId)).toEqual(expected);
        expect(await positions(gameId)).toEqual(range(count));
      }
    }
  });

  it.each([
    [-1, 0],
    [0, 3],
    [3, 0],
  ])('returns false for (%i, %i) and changes nothing', async (from, to) => {
    const { gameId } = await seed(3);
    expect(await repo.reorder(gameId, from, to)).toBe(false);
    expect(await names(gameId)).toEqual(['P0', 'P1', 'P2']);
  });

  it('returns false for an unknown game', async () => {
    expect(await repo.reorder('missing', 0, 0)).toBe(false);
  });

  it('keeps a permutation with contiguous positions when reorders run in parallel', async () => {
    const { gameId } = await seed(10);
    const moves = range(25).map((i) => [(i * 3) % 10, (i * 7 + 1) % 10] as const);
    await Promise.all(moves.map(([from, to]) => repo.reorder(gameId, from, to)));
    expect(await positions(gameId)).toEqual(range(10));
    expect((await names(gameId)).sort()).toEqual(
      range(10)
        .map((i) => `P${i}`)
        .sort()
    );
  });
});

describe('GameRepository.setTeamCount', () => {
  it('updates the count and returns the game with its players', async () => {
    const { gameId } = await seed(3);
    const game = await repo.setTeamCount(gameId, 3);
    expect(game).toMatchObject({ id: gameId, teamCount: 3, teams: [] });
    expect(game?.players).toHaveLength(3);
    expect((await repo.findById(gameId))?.teamCount).toBe(3);
  });

  it('returns null for an unknown game', async () => {
    expect(await repo.setTeamCount('missing', 3)).toBeNull();
  });

  it('keeps the teams of an earlier sort', async () => {
    const { gameId } = await seed(4);
    await repo.sort(gameId);
    const game = await repo.setTeamCount(gameId, 4);
    expect(game?.teams).toHaveLength(2);
  });
});

describe('GameRepository.sort', () => {
  it('returns null for an unknown game', async () => {
    expect(await repo.sort('missing')).toBeNull();
  });

  it('stores balanced teams, marks the game complete and returns what findById returns', async () => {
    const { gameId, ids } = await seed(5);
    await repo.setPriority(gameId, ids[4]!, true);

    const sorted = await repo.sort(gameId);

    expect(sorted?.gameStatus).toBe('complete');
    expect(sorted?.teams.map((team) => team.name)).toEqual(['Time 1', 'Time 2']);
    expect(
      sorted?.teams
        .flatMap((team) => team.players)
        .map((p) => p.id)
        .sort()
    ).toEqual([...ids].sort());
    expect(await repo.findById(gameId)).toEqual(sorted);
  });

  it('keeps the players of each team in the order the sort assigned them', async () => {
    const { gameId } = await seed(6);
    const sorted = await repo.sort(gameId);
    expect(sorted?.teams.map((team) => team.players.map((p) => p.name))).toEqual([
      ['P0', 'P2', 'P4'],
      ['P1', 'P3', 'P5'],
    ]);
    expect((await repo.findById(gameId))?.teams.map((t) => t.players.map((p) => p.name))).toEqual([
      ['P0', 'P2', 'P4'],
      ['P1', 'P3', 'P5'],
    ]);
  });

  it('supports an empty game and more teams than players', async () => {
    const empty = await repo.create();
    expect((await repo.sort(empty.id))?.teams).toHaveLength(2);
    const { gameId } = await seed(2);
    await repo.setTeamCount(gameId, 5);
    const sorted = await repo.sort(gameId);
    expect(sorted?.teams).toHaveLength(5);
    expect((await repo.findById(gameId))?.teams.map((t) => t.players.length)).toEqual([
      1, 1, 0, 0, 0,
    ]);
  });

  it('replaces the teams of an earlier sort instead of adding to them', async () => {
    const { gameId } = await seed(4);
    await repo.sort(gameId);
    await repo.setTeamCount(gameId, 3);
    await repo.sort(gameId);
    expect(await rows(database, 'SELECT id FROM teams WHERE game_id = ?1', gameId)).toHaveLength(3);
    expect(
      await rows(
        database,
        'SELECT tp.team_id FROM team_players tp JOIN teams t ON t.id = tp.team_id WHERE t.game_id = ?1',
        gameId
      )
    ).toHaveLength(4);
  });

  it('is safe to run twice in parallel: one complete set of teams remains', async () => {
    const { gameId } = await seed(7);
    const results = await Promise.all([repo.sort(gameId), repo.sort(gameId), repo.sort(gameId)]);
    expect(results.every((game) => game?.gameStatus === 'complete')).toBe(true);
    expect(await rows(database, 'SELECT id FROM teams WHERE game_id = ?1', gameId)).toHaveLength(2);
    expect(
      await rows(
        database,
        'SELECT tp.team_id FROM team_players tp JOIN teams t ON t.id = tp.team_id WHERE t.game_id = ?1',
        gameId
      )
    ).toHaveLength(7);
  });

  describe('when the game changes between the read and the write', () => {
    const interfering = (mutate: (call: number) => Promise<void>): GameRepository => {
      let call = 0;
      return new GameRepository(database.db, (db) => {
        const real = new GameQuery(db);
        const replaceTeams = real.replaceTeams.bind(real);
        real.replaceTeams = async (...args) => {
          await mutate(++call);
          return replaceTeams(...args);
        };
        return real;
      });
    };

    it('writes nothing for the stale snapshot and recomputes from fresh data', async () => {
      const { gameId, ids } = await seed(4);
      const flaky = interfering(async (call) => {
        if (call === 1) await repo.setPriority(gameId, ids[3]!, true);
      });

      const sorted = await flaky.sort(gameId);

      expect(sorted?.players.find((p) => p.id === ids[3])?.priority).toBe(true);
      expect(sorted?.teams[0]?.players.map((p) => p.id)[0]).toBe(ids[3]);
      expect(await repo.findById(gameId)).toEqual(sorted);
    });

    it('recomputes when the team count changed meanwhile', async () => {
      const { gameId } = await seed(6);
      const flaky = interfering(async (call) => {
        if (call === 1) await repo.setTeamCount(gameId, 3);
      });
      expect((await flaky.sort(gameId))?.teams).toHaveLength(3);
    });

    it('recomputes when a player was added or removed meanwhile', async () => {
      const { gameId, ids } = await seed(4);
      const flaky = interfering(async (call) => {
        if (call === 1) await repo.addPlayer(gameId, 'Late');
        if (call === 2) await repo.removePlayer(gameId, ids[0]!);
      });
      const sorted = await flaky.sort(gameId);
      expect(sorted?.players).toHaveLength(4);
      expect(await repo.findById(gameId)).toEqual(sorted);
    });

    it('returns null when the game disappears meanwhile', async () => {
      const { gameId } = await seed(2);
      const flaky = interfering(async (call) => {
        if (call === 1) await database.db.run(stmt('DELETE FROM games WHERE id = ?1', gameId));
      });
      expect(await flaky.sort(gameId)).toBeNull();
    });

    it('gives up after three stale attempts and leaves the stored teams untouched', async () => {
      const { gameId, ids } = await seed(4);
      await repo.sort(gameId);
      const before = await repo.findById(gameId);
      let toggle = false;
      const flaky = interfering(async () => {
        toggle = !toggle;
        await repo.setPriority(gameId, ids[0]!, toggle);
      });

      await expect(flaky.sort(gameId)).rejects.toThrow('kept changing');

      const after = await repo.findById(gameId);
      const ids2 = (g: typeof after) => g?.teams.map((t) => t.players.map((p) => p.id));
      expect(ids2(after)).toEqual(ids2(before));
    });
  });
});
