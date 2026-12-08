import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { GameQuery, rowToGame, rowToPlayer, rowsToTeams } from '../index.js';

const P1 = '00000000-0000-0000-0000-000000000001';
const P2 = '00000000-0000-0000-0000-000000000002';
const T1 = '00000000-0000-0000-0000-0000000000a1';

let d1: TestD1;
let q: GameQuery;

beforeAll(async () => {
  d1 = await createTestD1();
  q = new GameQuery(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await resetD1(d1.db);
  await q.insertGame('game1', null).run();
});

const playerRow = (priority: number, notes: string | null, role: string | null = null) => ({
  id: P1,
  game_id: 'game1',
  name: 'Ana',
  priority,
  notes,
  role,
  position: 0,
  created_at: '2026-03-15T12:00:00.000Z',
});

describe('row mapping', () => {
  it('maps a player row', () => {
    expect(rowToPlayer(playerRow(1, null))).toEqual({
      id: P1,
      name: 'Ana',
      priority: true,
      notes: undefined,
      role: undefined,
      timestamp: new Date('2026-03-15T12:00:00.000Z'),
    });
    expect(rowToPlayer(playerRow(0, 'gk', 'defender'))).toMatchObject({
      priority: false,
      notes: 'gk',
      role: 'defender',
    });
  });

  it('maps a game row', () => {
    expect(
      rowToGame(
        {
          id: 'game1',
          room_id: null,
          team_count: 3,
          game_status: 'complete',
          created_at: '2026-03-15T12:00:00.000Z',
        },
        [],
        []
      )
    ).toEqual({
      id: 'game1',
      roomId: null,
      players: [],
      teamCount: 3,
      gameStatus: 'complete',
      teams: [],
      createdAt: new Date('2026-03-15T12:00:00.000Z'),
      details: {
        date: null,
        time: null,
        placeName: null,
        mapUrl: null,
        costPerPlayerCents: null,
        maxPlayers: null,
      },
    });
  });

  it('joins teams to their players and skips assignments of unknown players', () => {
    const players = [rowToPlayer(playerRow(0, null))];
    expect(
      rowsToTeams(
        [{ id: T1, game_id: 'game1', name: 'Time 1', position: 1 }],
        [
          { team_id: T1, game_player_id: P1 },
          { team_id: T1, game_player_id: P2 },
        ],
        players
      )
    ).toEqual([{ id: T1, name: 'Time 1', players }]);
    expect(rowsToTeams([], [], players)).toEqual([]);
  });
});

describe('statements', () => {
  it('insertGame returns the row with defaults', async () => {
    expect(await q.selectGame('game1').first()).toMatchObject({
      id: 'game1',
      room_id: null,
      team_count: 2,
      game_status: 'setup',
    });
    expect(await q.selectGame('nope').first()).toBeNull();
  });

  it('selectGame joins the details of the room, and gives null details without a room', async () => {
    await d1.db
      .prepare(
        "INSERT INTO rooms (id, play_date, place_name, cost_per_player_cents) VALUES ('roomD', '2026-12-05', 'Quadra', 900)"
      )
      .run();
    await q.insertGameForRoom('gameD', 'roomD').run();
    expect(await q.selectGame('gameD').first()).toMatchObject({
      id: 'gameD',
      room_id: 'roomD',
      play_date: '2026-12-05',
      play_time: null,
      place_name: 'Quadra',
      cost_per_player_cents: 900,
    });
    expect(await q.selectRoomDetails('roomD').first()).toMatchObject({ place_name: 'Quadra' });
    expect(await q.selectRoomDetails('nope').first()).toBeNull();
    expect(await q.selectGame('game1').first()).toMatchObject({
      room_id: null,
      play_date: null,
      cost_per_player_cents: null,
    });
  });

  it('insertGameForRoom needs an existing room without a game', async () => {
    await d1.db.prepare("INSERT INTO rooms (id) VALUES ('room1')").run();
    expect(await q.selectRoomExists('room1').first()).toEqual({ found: 1 });
    expect(await q.selectRoomExists('nope').first()).toBeNull();
    expect(await q.insertGameForRoom('game2', 'room1').first()).toMatchObject({ room_id: 'room1' });
    expect(await q.insertGameForRoom('game3', 'room1').first()).toBeNull();
    expect(await q.insertGameForRoom('game4', 'nope').first()).toBeNull();
  });

  it('insertPlayerIfGameExists skips a game that does not exist', async () => {
    const player = { name: 'Ana', priority: true, notes: undefined, role: undefined };
    await q.insertPlayerIfGameExists(P1, 'game1', player, 0).run();
    await q.insertPlayerIfGameExists(P2, 'ghost', player, 0).run();
    const rows = (await q.selectPlayersByGame('game1').all()).results;
    expect(rows).toMatchObject([{ id: P1, priority: 1, notes: null, role: null }]);
    expect((await q.selectPlayersByGame('ghost').all()).results).toEqual([]);
  });

  it('insertPlayerAtEnd and updatePlayerPriority store 0 and 1', async () => {
    expect(await q.insertPlayerAtEnd(P1, 'game1', 'Ana', null, null).first()).toMatchObject({
      position: 0,
      priority: 0,
      role: null,
    });
    expect(await q.insertPlayerAtEnd(P2, 'game1', 'Bia', 'x', 'attacker').first()).toMatchObject({
      position: 1,
      role: 'attacker',
    });
    expect(await q.updatePlayerPriority('game1', P1, true).first()).toMatchObject({ priority: 1 });
    expect(await q.updatePlayerPriority('game1', 'nope', true).first()).toBeNull();
  });

  it('insertPlayerIfGameExists copies the role and keeps null as null', async () => {
    await q
      .insertPlayerIfGameExists(
        P1,
        'game1',
        { name: 'Ana', priority: false, role: 'midfielder' },
        0
      )
      .run();
    await q.insertPlayerIfGameExists(P2, 'game1', { name: 'Bia', priority: false }, 1).run();
    const rows = (await q.selectPlayersByGame('game1').all()).results;
    expect(rows).toMatchObject([{ role: 'midfielder' }, { role: null }]);
  });

  it('updatePlayerRole stores a role, clears it and finds no unknown player', async () => {
    await q.insertPlayerAtEnd(P1, 'game1', 'Ana', null, null).run();
    expect(await q.updatePlayerRole('game1', P1, 'defender').first()).toMatchObject({
      id: P1,
      role: 'defender',
    });
    expect(await q.updatePlayerRole('game1', P1, null).first()).toMatchObject({ role: null });
    expect(await q.updatePlayerRole('game1', P2, 'defender').first()).toBeNull();
  });

  it('the role column accepts goalkeeper and rejects a value outside the four roles', async () => {
    await q.insertPlayerAtEnd(P1, 'game1', 'Ana', null, null).run();
    await d1.db.prepare("UPDATE game_players SET role = 'goalkeeper' WHERE id = ?").bind(P1).run();
    await expect(
      d1.db.prepare("UPDATE game_players SET role = 'keeper' WHERE id = ?").bind(P1).run()
    ).rejects.toThrow();
  });

  it('team statements write and read teams with their players', async () => {
    await q.insertPlayerAtEnd(P1, 'game1', 'Ana', null, null).run();
    await d1.db.batch([
      q.insertTeam(T1, 'game1', 'Time 1', 1),
      q.insertTeamPlayer(T1, P1),
      q.updateGameStatus('game1', 'complete'),
    ]);
    expect((await q.selectTeams('game1').all()).results).toMatchObject([
      { id: T1, name: 'Time 1' },
    ]);
    expect((await q.selectTeamPlayers('game1').all()).results).toEqual([
      { team_id: T1, game_player_id: P1 },
    ]);
    expect(await q.selectGame('game1').first()).toMatchObject({ game_status: 'complete' });
    await q.deleteTeamsByGame('game1').run();
    expect((await q.selectTeams('game1').all()).results).toEqual([]);
    expect((await q.selectTeamPlayers('game1').all()).results).toEqual([]);
  });

  it('updateTeamCount returns the updated row or nothing', async () => {
    expect(await q.updateTeamCount('game1', 4).first()).toMatchObject({ team_count: 4 });
    expect(await q.updateTeamCount('nope', 4).first()).toBeNull();
  });
});

describe('ratings', () => {
  const R1 = '00000000-0000-0000-0000-0000000000b1';
  const player = { name: 'Ana', priority: false };

  const rated = async (): Promise<void> => {
    await d1.db.prepare("INSERT INTO rooms (id, visibility) VALUES ('room1', 'public')").run();
    await d1.db
      .prepare(
        'INSERT INTO room_players (id, room_id, name, priority, position, rating_tenths) VALUES (?, ?, ?, 0, 0, 85)'
      )
      .bind(R1, 'room1', 'Ana')
      .run();
  };

  const stored = async (): Promise<unknown[]> =>
    (await d1.db.prepare('SELECT id, rating_tenths FROM game_players ORDER BY position').all())
      .results;

  it('insertPlayerIfGameExists copies the rating of the room player it is given', async () => {
    await rated();
    await q.insertPlayerIfGameExists(P1, 'game1', player, 0, R1).run();
    expect(await stored()).toEqual([{ id: P1, rating_tenths: 85 }]);
  });

  it('insertPlayerIfGameExists stores NULL without a room player or for an unknown one', async () => {
    await rated();
    await q.insertPlayerIfGameExists(P1, 'game1', player, 0).run();
    await q.insertPlayerIfGameExists(P2, 'game1', player, 1, 'ghost').run();
    expect(await stored()).toEqual([
      { id: P1, rating_tenths: null },
      { id: P2, rating_tenths: null },
    ]);
  });

  it('insertPlayerAtEnd stores no rating', async () => {
    await q.insertPlayerAtEnd(P1, 'game1', 'Guest', null, null).first();
    expect(await stored()).toEqual([{ id: P1, rating_tenths: null }]);
  });

  it('selectRatings returns only the rated players of the game', async () => {
    await rated();
    await q.insertPlayerIfGameExists(P1, 'game1', player, 0, R1).run();
    await q.insertPlayerIfGameExists(P2, 'game1', player, 1).run();
    expect((await q.selectRatings('game1').all()).results).toEqual([{ id: P1, rating_tenths: 85 }]);
  });

  it('no player or game read selects the rating column', async () => {
    await rated();
    await q.insertPlayerIfGameExists(P1, 'game1', player, 0, R1).run();
    const rows = (await q.selectPlayersByGame('game1').all()).results;
    const game = (await q.selectGame('game1').all()).results;
    expect(JSON.stringify([rows, game])).not.toMatch(/rating/i);
    const added = await q.insertPlayerAtEnd(P2, 'game1', 'Guest', null, null).first();
    expect(JSON.stringify(added)).not.toMatch(/rating/i);
  });
});
