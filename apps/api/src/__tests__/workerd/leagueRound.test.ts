import { describe, expect, it, vi } from 'vitest';
import { LeagueRepository } from '@modules/league/repository/index.js';
import type { AppConfig } from '@core/config/index.js';
import { composeControllers } from '../../composition.js';
import { createTestD1, resetD1 } from '../helpers/d1.js';

// The composition root adapts the room service to the league's RoomPort; this runs it on a real D1.

describe('composeControllers on a real D1', () => {
  const config = {
    environment: 'test',
    sessionSecret: 'a'.repeat(32),
    google: undefined,
  } as unknown as AppConfig;

  it('opens a public room for a round through the room service, with roles and league details', async () => {
    const d1 = await createTestD1();
    await resetD1(d1.db);
    const owner = '00000000-0000-4000-8000-000000000001';
    await d1.db.prepare('DELETE FROM users').run();
    await d1.db
      .prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'a')")
      .bind(owner)
      .run();
    const created = await new LeagueRepository(d1.db).create(owner, 'Racha', ['Ana', 'Bia'], {
      placeName: 'Quadra',
      mapUrl: null,
      playTime: '20:00',
      costPerPlayerCents: 1500,
      maxPlayers: 12,
    });
    if (!created.ok) throw new Error('setup');
    await d1.db
      .prepare("UPDATE league_players SET role = 'goalkeeper' WHERE id = ?")
      .bind(created.data.players[0]!.id)
      .run();

    const { leagueRoundController } = composeControllers(d1.db, config);
    const json = vi.fn((body: unknown, status?: number) => ({ body, status }));
    const c = {
      get: () => owner,
      json,
      req: { valid: () => ({ rotatingPlayerIds: [] }), param: () => created.data.id },
    };
    await leagueRoundController.create(c as never);

    const [{ round }, status] = json.mock.calls[0] as [
      { round: { roomId: string; number: number } },
      number,
    ];
    expect(status).toBe(201);
    expect(round.number).toBe(1);
    const room = await d1.db
      .prepare(
        'SELECT visibility, play_date, play_time, place_name, cost_per_player_cents, max_players FROM rooms WHERE id = ?'
      )
      .bind(round.roomId)
      .first();
    expect(room).toEqual({
      visibility: 'public',
      play_date: null,
      play_time: '20:00',
      place_name: 'Quadra',
      cost_per_player_cents: 1500,
      max_players: 12,
    });
    const players = await d1.db
      .prepare('SELECT name, role, position FROM room_players WHERE room_id = ? ORDER BY position')
      .bind(round.roomId)
      .all();
    expect(players.results).toEqual([
      { name: 'Ana', role: 'goalkeeper', position: 0 },
      { name: 'Bia', role: null, position: 1 },
    ]);
    const links = await d1.db
      .prepare('SELECT COUNT(*) AS n FROM league_round_players WHERE room_player_id IS NOT NULL')
      .first<{ n: number }>();
    expect(links!.n).toBe(2);
  });
});
