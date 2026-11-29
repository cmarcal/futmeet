import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stmt } from '@core/framework/d1/index.js';
import {
  createTestDatabase,
  rows,
  type TestDatabase,
} from '@core/framework/d1/__tests__/testDatabase.js';
import { GameQuery, sortSnapshot } from '@modules/game/query/index.js';

let database: TestDatabase;
let query: GameQuery;

const GAME = 'g'.repeat(21);
const ROOM = 'r'.repeat(21);
const PLAYER = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const TEAM = (n: number): string => `11111111-1111-1111-1111-${String(n).padStart(12, '0')}`;

beforeEach(async () => {
  database = createTestDatabase();
  query = new GameQuery(database.db);
  await query.insertGame(GAME, null);
});

afterEach(() => database.d1.close());

describe('GameQuery.insertGame and findById', () => {
  it('maps the row: Date createdAt, defaults and a null room', async () => {
    expect(await query.findById(GAME)).toEqual({
      id: GAME,
      roomId: null,
      players: [],
      teamCount: 2,
      gameStatus: 'setup',
      teams: [],
      createdAt: expect.any(Date),
    });
  });

  it('returns null for a missing game', async () => {
    expect(await query.findById('missing')).toBeNull();
  });

  it('lists team members in the order they were inserted and skips unknown players', async () => {
    await query.insertPlayer(PLAYER(1), GAME, 'Ana', null);
    await query.insertPlayer(PLAYER(2), GAME, 'Bia', null);
    await query.insertPlayer(PLAYER(3), GAME, 'Caio', null);
    const snapshot = sortSnapshot(2, await query.selectPlayersByGame(GAME));
    await query.replaceTeams(GAME, snapshot, [
      { id: TEAM(1), name: 'Time 1', playerIds: [PLAYER(3), PLAYER(1)] },
      { id: TEAM(2), name: 'Time 2', playerIds: [PLAYER(2)] },
    ]);
    const game = await query.findById(GAME);
    expect(game?.teams.map((t) => [t.name, t.players.map((p) => p.name)])).toEqual([
      ['Time 1', ['Caio', 'Ana']],
      ['Time 2', ['Bia']],
    ]);
    expect(game?.gameStatus).toBe('complete');
  });
});

describe('GameQuery.createFromRoom', () => {
  beforeEach(async () => {
    await database.db.run(stmt('INSERT INTO rooms (id) VALUES (?1)', ROOM));
  });

  const players = [
    { id: PLAYER(1), name: 'Ana', priority: true, notes: null },
    { id: PLAYER(2), name: "O'Neil", priority: false, notes: 'a "quote"' },
  ];

  it('inserts the game and the players with positions in input order', async () => {
    const outcome = await query.createFromRoom('new-game', ROOM, players);
    expect(outcome).toMatchObject({ roomExists: true, started: false });
    expect(outcome.game).toMatchObject({ id: 'new-game', roomId: ROOM, players: [], teams: [] });
    const stored = await rows<{
      name: string;
      priority: number;
      notes: string | null;
      position: number;
    }>(
      database,
      'SELECT name, priority, notes, position FROM game_players WHERE game_id = ?1 ORDER BY position',
      'new-game'
    );
    expect(stored).toEqual([
      { name: 'Ana', priority: 1, notes: null, position: 0 },
      { name: "O'Neil", priority: 0, notes: 'a "quote"', position: 1 },
    ]);
  });

  it('reports a missing room without inserting anything', async () => {
    const outcome = await query.createFromRoom('new-game', 'missing', players);
    expect(outcome).toEqual({ roomExists: false, started: false, game: null });
    expect(await rows(database, 'SELECT id FROM game_players')).toEqual([]);
  });

  it('reports a started room without inserting anything', async () => {
    await query.createFromRoom('first-game', ROOM, []);
    const outcome = await query.createFromRoom('second-game', ROOM, players);
    expect(outcome).toEqual({ roomExists: true, started: true, game: null });
    expect(await rows(database, 'SELECT id FROM game_players')).toEqual([]);
  });
});

describe('GameQuery players', () => {
  it('insertPlayer returns null for a missing game', async () => {
    expect(await query.insertPlayer(PLAYER(1), 'missing', 'Ana', null)).toBeNull();
  });

  it('insertPlayer appends and updatePlayerPriority maps 0/1', async () => {
    await query.insertPlayer(PLAYER(1), GAME, 'Ana', null);
    const second = await query.insertPlayer(PLAYER(2), GAME, 'Bia', 'n');
    expect(second).toMatchObject({ name: 'Bia', notes: 'n', priority: false });
    expect(await query.updatePlayerPriority(GAME, PLAYER(2), true)).toMatchObject({
      priority: true,
    });
    expect(await query.updatePlayerPriority(GAME, PLAYER(9), true)).toBeNull();
    expect((await query.selectPlayersByGame(GAME)).map((p) => p.priority)).toEqual([false, true]);
  });

  it('deletePlayer closes the gap and reports whether it removed a row', async () => {
    for (let i = 1; i <= 3; i++) await query.insertPlayer(PLAYER(i), GAME, `P${i}`, null);
    expect(await query.deletePlayer(GAME, PLAYER(1))).toBe(true);
    expect(await query.deletePlayer(GAME, PLAYER(1))).toBe(false);
    expect(
      (
        await rows<{ position: number }>(
          database,
          'SELECT position FROM game_players ORDER BY position'
        )
      ).map((row) => row.position)
    ).toEqual([0, 1]);
  });

  it('reorderPlayers reports whether the indices were inside the list', async () => {
    for (let i = 1; i <= 3; i++) await query.insertPlayer(PLAYER(i), GAME, `P${i}`, null);
    expect(await query.reorderPlayers(GAME, 2, 0)).toBe(true);
    expect(await query.reorderPlayers(GAME, 0, 3)).toBe(false);
    expect(await query.reorderPlayers(GAME, -1, 0)).toBe(false);
    expect((await query.selectPlayersByGame(GAME)).map((p) => p.name)).toEqual(['P3', 'P1', 'P2']);
  });
});

describe('GameQuery.updateTeamCount', () => {
  it('returns the updated game, or null when it does not exist', async () => {
    expect(await query.updateTeamCount(GAME, 4)).toMatchObject({ id: GAME, teamCount: 4 });
    expect(await query.updateTeamCount('missing', 4)).toBeNull();
  });

  it('lets the database enforce the 2..10 range', async () => {
    await expect(query.updateTeamCount(GAME, 11)).rejects.toThrow(/CHECK constraint failed/);
  });
});

describe('GameQuery.replaceTeams', () => {
  beforeEach(async () => {
    await query.insertPlayer(PLAYER(1), GAME, 'Ana', null);
    await query.insertPlayer(PLAYER(2), GAME, 'Bia', null);
  });

  const teams = [
    { id: TEAM(1), name: 'Time 1', playerIds: [PLAYER(1)] },
    { id: TEAM(2), name: 'Time 2', playerIds: [PLAYER(2)] },
  ];

  it('applies when the snapshot matches and builds the snapshot string the SQL compares against', async () => {
    const players = await query.selectPlayersByGame(GAME);
    expect(sortSnapshot(2, players)).toBe(`2|${PLAYER(1)}:0,${PLAYER(2)}:0`);
    expect(await query.replaceTeams(GAME, sortSnapshot(2, players), teams)).toBe(true);
    expect(await rows(database, 'SELECT id FROM teams')).toHaveLength(2);
  });

  it.each([
    ['another team count', `3|${PLAYER(1)}:0,${PLAYER(2)}:0`],
    ['a different priority', `2|${PLAYER(1)}:1,${PLAYER(2)}:0`],
    ['a different order', `2|${PLAYER(2)}:0,${PLAYER(1)}:0`],
    ['a missing player', `2|${PLAYER(1)}:0`],
  ])('changes nothing when the snapshot has %s', async (_label, snapshot) => {
    expect(await query.replaceTeams(GAME, snapshot, teams)).toBe(false);
    expect(await rows(database, 'SELECT id FROM teams')).toEqual([]);
    expect((await query.findById(GAME))?.gameStatus).toBe('setup');
  });

  it('matches a game without players using the empty list', async () => {
    const empty = 'e'.repeat(21);
    await query.insertGame(empty, null);
    expect(await query.replaceTeams(empty, sortSnapshot(2, []), [])).toBe(true);
  });

  it('is atomic: a failing insert rolls back the delete and the status change', async () => {
    const snapshot = sortSnapshot(2, await query.selectPlayersByGame(GAME));
    await query.replaceTeams(GAME, snapshot, teams);
    await expect(
      query.replaceTeams(GAME, snapshot, [
        { id: TEAM(3), name: 'x'.repeat(60), playerIds: [PLAYER(1)] },
      ])
    ).rejects.toThrow(/CHECK constraint failed/);
    expect(
      (await rows<{ id: string }>(database, 'SELECT id FROM teams ORDER BY position')).map(
        (r) => r.id
      )
    ).toEqual([TEAM(1), TEAM(2)]);
  });
});
