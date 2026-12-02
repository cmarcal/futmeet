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
        position: 0,
        created_at: '2026-03-15T12:00:00.000Z',
      })
    ).toEqual({
      id: PLAYER,
      name: 'Ana',
      priority: true,
      notes: undefined,
      timestamp: new Date('2026-03-15T12:00:00.000Z'),
    });
    expect(
      rowToPlayer({
        id: PLAYER,
        room_id: 'room1',
        name: 'Ana',
        priority: 0,
        notes: 'gk',
        position: 0,
        created_at: '2026-03-15T12:00:00.000Z',
      })
    ).toMatchObject({ priority: false, notes: 'gk' });
  });

  it('maps a room row', () => {
    expect(rowToRoom({ id: 'room1', created_at: '2026-03-15T12:00:00.000Z' }, [])).toEqual({
      id: 'room1',
      players: [],
      createdAt: new Date('2026-03-15T12:00:00.000Z'),
      gameId: null,
      details: { date: null, time: null, placeName: null, mapUrl: null, cost: null },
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
      cost_cents: 1500,
      cost_type: 'per_player',
    };
    expect(rowToRoom(row, []).details).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      cost: { amountCents: 1500, type: 'per_player' },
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

  it('insertPlayerAtEnd appends and returns the new row, or nothing for a missing room', async () => {
    const first = await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null).first();
    expect(first).toMatchObject({ id: PLAYER, name: 'Ana', position: 0, priority: 0, notes: null });
    const second = await q
      .insertPlayerAtEnd('00000000-0000-0000-0000-000000000002', 'room1', 'Bia', 'x')
      .first();
    expect(second).toMatchObject({ position: 1, notes: 'x' });
    expect(await q.insertPlayerAtEnd(PLAYER, 'nope', 'Ana', null).first()).toBeNull();
  });

  it('every guarded write is a no-op once the room has a game', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null).run();
    await d1.db.prepare("INSERT INTO games (id, room_id) VALUES ('g', 'room1')").run();
    expect(await q.selectRoomHasGame('room1').first()).toEqual({ found: 1 });
    expect(await q.selectRoom('room1').first()).toMatchObject({ game_id: 'g' });
    expect(await q.insertPlayerAtEnd('x'.repeat(36), 'room1', 'Bia', null).first()).toBeNull();
    expect(await q.updatePlayerPriority('room1', PLAYER, true).first()).toBeNull();
    expect((await q.deleteAllPlayers('room1').run()).meta.changes).toBe(0);
    expect((await q.selectPlayersByRoom('room1').all()).results).toHaveLength(1);
  });

  it('updateDetails replaces every detail column and selectRoom returns them', async () => {
    const details = {
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra do Parque',
      mapUrl: 'https://maps.example.com/q',
      cost: { amountCents: 12000, type: 'total' as const },
    };
    expect(await q.updateDetails('room1', details).first()).toMatchObject({
      id: 'room1',
      play_date: '2026-12-05',
      play_time: '19:30',
      place_name: 'Quadra do Parque',
      map_url: 'https://maps.example.com/q',
      cost_cents: 12000,
      cost_type: 'total',
    });
    expect(await q.selectRoom('room1').first()).toMatchObject({ place_name: 'Quadra do Parque' });
    const cleared = await q
      .updateDetails('room1', {
        date: null,
        time: null,
        placeName: 'So o local',
        mapUrl: null,
        cost: null,
      })
      .first();
    expect(cleared).toMatchObject({
      play_date: null,
      place_name: 'So o local',
      cost_cents: null,
      cost_type: null,
    });
  });

  it('updateDetails returns no row for a missing room or once the room has a game', async () => {
    const details = {
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra do Parque',
      mapUrl: 'https://maps.example.com/q',
      cost: { amountCents: 12000, type: 'total' as const },
    };
    expect(await q.updateDetails('nope', details).first()).toBeNull();
    await d1.db.prepare("INSERT INTO games (id, room_id) VALUES ('g', 'room1')").run();
    expect(await q.updateDetails('room1', details).first()).toBeNull();
    expect(await q.selectRoom('room1').first()).toMatchObject({ place_name: null });
  });

  it('updatePlayerPriority stores 1 and 0', async () => {
    await q.insertPlayerAtEnd(PLAYER, 'room1', 'Ana', null).run();
    expect(await q.updatePlayerPriority('room1', PLAYER, true).first()).toMatchObject({
      priority: 1,
    });
    expect(await q.updatePlayerPriority('room1', PLAYER, false).first()).toMatchObject({
      priority: 0,
    });
  });

  it('selectRoomHasGame is null for a room without a game', async () => {
    expect(await q.selectRoomHasGame('room1').first()).toBeNull();
  });
});
