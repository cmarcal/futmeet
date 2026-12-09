import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { RoomQuery, rowToPlayer, rowToRoom } from '../index.js';

const PLAYER = '550e8400-e29b-41d4-a716-446655440000';

let d1: TestD1;
let q: RoomQuery;

beforeAll(async () => {
  d1 = await createTestD1();
  q = new RoomQuery(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await resetD1(d1.db);
  await q.insertRoom('room1').run();
});

describe('row mapping', () => {
  it('maps a player row: 0/1 to boolean, null notes to undefined, text to Date', () => {
    expect(
      rowToPlayer({
        id: PLAYER,
        room_id: 'room1',
        name: 'Ana',
        priority: 1,
        notes: null,
        role: null,
        position: 0,
        created_at: '2026-03-15T12:00:00.000Z',
      })
    ).toEqual({
      id: PLAYER,
      name: 'Ana',
      priority: true,
      notes: undefined,
      role: undefined,
      timestamp: new Date('2026-03-15T12:00:00.000Z'),
    });
    expect(
      rowToPlayer({
        id: PLAYER,
        room_id: 'room1',
        name: 'Ana',
        priority: 0,
        notes: 'gk',
        role: 'defender',
        position: 0,
        created_at: '2026-03-15T12:00:00.000Z',
      })
    ).toMatchObject({ priority: false, notes: 'gk', role: 'defender' });
  });

  it('maps a room row', () => {
    expect(rowToRoom({ id: 'room1', created_at: '2026-03-15T12:00:00.000Z' }, [])).toEqual({
      id: 'room1',
      players: [],
      createdAt: new Date('2026-03-15T12:00:00.000Z'),
      gameId: null,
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

  it('maps the details columns of a room row', () => {
    const row = {
      id: 'room1',
      created_at: '2026-03-15T12:00:00.000Z',
      play_date: '2026-12-05',
      play_time: '19:30',
      place_name: 'Quadra',
      map_url: 'https://maps.example.com',
      cost_per_player_cents: 1500,
      max_players: 12,
    };
    expect(rowToRoom(row, []).details).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      costPerPlayerCents: 1500,
      maxPlayers: 12,
    });
  });

  it('maps the game id of a started room', () => {
    const row = { id: 'room1', created_at: '2026-03-15T12:00:00.000Z', game_id: 'game1' };
    expect(rowToRoom(row, []).gameId).toBe('game1');
  });
});

describe('statements', () => {
  it('insertRoom returns the row, selectRoom and selectRoomExists find it', async () => {
    expect(await q.selectRoom('room1').first()).toMatchObject({ id: 'room1' });
    expect(await q.selectRoom('nope').first()).toBeNull();
    expect(await q.selectRoom('room1').first()).toMatchObject({ game_id: null });
    expect(await q.selectRoomExists('room1').first()).toEqual({ found: 1 });
    expect(await q.selectRoomExists('nope').first()).toBeNull();
  });

  it('insertRoom stores the room as public', async () => {
    const row = await d1.db
      .prepare('SELECT visibility FROM rooms WHERE id = ?')
      .bind('room1')
      .first();
    expect(row).toEqual({ visibility: 'public' });
  });

  it('insertPlayerAtEnd appends and returns the new row, or nothing for a missing room', async () => {
    const first = await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null, null).first();
    expect(first).toMatchObject({
      id: PLAYER,
      name: 'Ana',
      position: 0,
      priority: 0,
      notes: null,
      role: null,
    });
    const second = await q
      .insertPlayerAtEnd('00000000-0000-0000-0000-000000000002', 'room1', 'Bia', 'x', 'attacker')
      .first();
    expect(second).toMatchObject({ position: 1, notes: 'x', role: 'attacker' });
    expect(await q.insertPlayerAtEnd(PLAYER, 'nope', 'Ana', null, null).first()).toBeNull();
  });

  it('every guarded write is a no-op once the room has a game', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null, null).run();
    await d1.db.prepare("INSERT INTO games (id, room_id) VALUES ('g', 'room1')").run();
    expect(await q.selectRoomHasGame('room1').first()).toEqual({ found: 1 });
    expect(await q.selectRoom('room1').first()).toMatchObject({ game_id: 'g' });
    expect(
      await q.insertPlayerAtEnd('x'.repeat(36), 'room1', 'Bia', null, null).first()
    ).toBeNull();
    expect(await q.updatePlayerPriority('room1', PLAYER, true).first()).toBeNull();
    expect(await q.updatePlayerRole('room1', PLAYER, 'defender').first()).toBeNull();
    expect((await q.deleteAllPlayers('room1').run()).meta.changes).toBe(0);
    expect((await q.selectPlayersByRoom('room1').all()).results).toHaveLength(1);
  });

  it('updateDetails replaces every detail column and selectRoom returns them', async () => {
    const details = {
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra do Parque',
      mapUrl: 'https://maps.example.com/q',
      costPerPlayerCents: 12000,
      maxPlayers: 12,
    };
    expect(await q.updateDetails('room1', details).first()).toMatchObject({
      id: 'room1',
      play_date: '2026-12-05',
      play_time: '19:30',
      place_name: 'Quadra do Parque',
      map_url: 'https://maps.example.com/q',
      cost_per_player_cents: 12000,
      max_players: 12,
    });
    expect(await q.selectRoom('room1').first()).toMatchObject({ place_name: 'Quadra do Parque' });
    const cleared = await q
      .updateDetails('room1', {
        date: null,
        time: null,
        placeName: 'So o local',
        mapUrl: null,
        costPerPlayerCents: null,
        maxPlayers: null,
      })
      .first();
    expect(cleared).toMatchObject({
      play_date: null,
      place_name: 'So o local',
      cost_per_player_cents: null,
      max_players: null,
    });
  });

  it('updateDetails returns no row for a missing room or once the room has a game', async () => {
    const details = {
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra do Parque',
      mapUrl: 'https://maps.example.com/q',
      costPerPlayerCents: 12000,
      maxPlayers: 12,
    };
    expect(await q.updateDetails('nope', details).first()).toBeNull();
    await d1.db.prepare("INSERT INTO games (id, room_id) VALUES ('g', 'room1')").run();
    expect(await q.updateDetails('room1', details).first()).toBeNull();
    expect(await q.selectRoom('room1').first()).toMatchObject({ place_name: null });
  });

  it('updatePlayerPriority stores 1 and 0', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null, null).run();
    expect(await q.updatePlayerPriority('room1', PLAYER, true).first()).toMatchObject({
      priority: 1,
    });
    expect(await q.updatePlayerPriority('room1', PLAYER, false).first()).toMatchObject({
      priority: 0,
    });
  });

  it('updatePlayerRole stores a role, clears it with null and finds no other player', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null, null).run();
    expect(await q.updatePlayerRole('room1', PLAYER, 'midfielder').first()).toMatchObject({
      id: PLAYER,
      role: 'midfielder',
    });
    expect(await q.updatePlayerRole('room1', PLAYER, null).first()).toMatchObject({ role: null });
    expect(await q.updatePlayerRole('room1', '1'.repeat(36), 'defender').first()).toBeNull();
    expect(await q.updatePlayerRole('nope', PLAYER, 'defender').first()).toBeNull();
  });

  it('the role column accepts goalkeeper and rejects a value outside the four roles', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null, null).run();
    await d1.db
      .prepare("UPDATE room_players SET role = 'goalkeeper' WHERE id = ?")
      .bind(PLAYER)
      .run();
    await expect(
      d1.db.prepare("UPDATE room_players SET role = 'keeper' WHERE id = ?").bind(PLAYER).run()
    ).rejects.toThrow();
  });

  it('selectRoomHasGame is null for a room without a game', async () => {
    expect(await q.selectRoomHasGame('room1').first()).toBeNull();
  });
});

describe('insertRoomWithDetails and insertPlayerAt', () => {
  it('writes a public room with its details and no date', async () => {
    await q
      .insertRoomWithDetails('room2', {
        time: '19:30',
        placeName: 'Quadra',
        mapUrl: 'https://maps.example.com/q',
        costPerPlayerCents: 2500,
        maxPlayers: 14,
      })
      .run();
    const row = await d1.db
      .prepare(
        'SELECT visibility, play_date, play_time, place_name, map_url, cost_per_player_cents, max_players FROM rooms WHERE id = ?'
      )
      .bind('room2')
      .first();
    expect(row).toEqual({
      visibility: 'public',
      play_date: null,
      play_time: '19:30',
      place_name: 'Quadra',
      map_url: 'https://maps.example.com/q',
      cost_per_player_cents: 2500,
      max_players: 14,
    });
  });

  it('writes a player with its role at the given position', async () => {
    await q.insertPlayerAt(PLAYER, 'room1', 'Ana', 'goalkeeper', 3).run();
    const row = await d1.db
      .prepare('SELECT name, role, priority, notes, position FROM room_players WHERE id = ?')
      .bind(PLAYER)
      .first();
    expect(row).toEqual({ name: 'Ana', role: 'goalkeeper', priority: 0, notes: null, position: 3 });
  });

  it('writes the priority star when asked and none by default', async () => {
    await q.insertPlayerAt(PLAYER, 'room1', 'Ana', null, 0, null, true).run();
    await q.insertPlayerAt('550e8400-e29b-41d4-a716-446655440001', 'room1', 'Bia', null, 1).run();
    const rows = await d1.db.prepare('SELECT priority FROM room_players ORDER BY position').all();
    expect(rows.results).toEqual([{ priority: 1 }, { priority: 0 }]);
  });

  it('writes the rating when given and NULL when not', async () => {
    await q.insertPlayerAt(PLAYER, 'room1', 'Ana', null, 0, 85).run();
    await q.insertPlayerAt('550e8400-e29b-41d4-a716-446655440001', 'room1', 'Bia', null, 1).run();
    const rows = await d1.db
      .prepare('SELECT rating_tenths FROM room_players ORDER BY position')
      .all();
    expect(rows.results).toEqual([{ rating_tenths: 85 }, { rating_tenths: null }]);
  });
});
