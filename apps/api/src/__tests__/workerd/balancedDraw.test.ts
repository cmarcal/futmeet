import { describe, expect, it, vi } from 'vitest';
import { LeagueRepository } from '@modules/league/repository/index.js';
import { LeagueScoreRepository } from '@modules/league/repository/scores.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { GameRepository } from '@modules/game/repository/index.js';
import type { AppConfig } from '@core/config/index.js';
import { composeControllers } from '../../composition.js';
import { createTestD1, resetD1, type TestD1 } from '../helpers/d1.js';

// A league round with the flag on copies averages into the room, the game copies them again, and the
// sort balances with them. No response along the way carries a rating.

const config = {
  environment: 'test',
  sessionSecret: 'a'.repeat(32),
  google: undefined,
} as unknown as AppConfig;
const owner = '00000000-0000-4000-8000-000000000001';

const setup = async (d1: TestD1, flagOn: boolean) => {
  await resetD1(d1.db);
  await d1.db.prepare('DELETE FROM users').run();
  await d1.db.prepare('DELETE FROM feature_flags').run();
  await d1.db
    .prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'a')")
    .bind(owner)
    .run();
  await d1.db
    .prepare('INSERT INTO feature_flags (name, enabled) VALUES (?, ?)')
    .bind('league-balanced-draw', flagOn ? 1 : 0)
    .run();
  const created = await new LeagueRepository(d1.db).create(owner, 'Racha', ['A', 'B', 'C', 'D'], {
    placeName: null,
    mapUrl: null,
    playTime: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  });
  if (!created.ok) throw new Error('setup');
  return created.data;
};

const round = async (d1: TestD1, leagueId: string) => {
  const { leagueRoundController } = composeControllers(d1.db, config);
  const json = vi.fn((body: unknown, status?: number) => ({ body, status }));
  const c = {
    get: () => owner,
    json,
    req: { valid: () => ({ rotatingPlayerIds: [] }), param: () => leagueId },
  };
  await leagueRoundController.create(c as never);
  return json.mock.calls[0]![0] as { round: { id: string; roomId: string } };
};

const gradeFirstRound = async (d1: TestD1, leagueId: string, ids: string[]) => {
  const first = await round(d1, leagueId);
  const values = [90, 10, 90, 10];
  const result = await new LeagueScoreRepository(d1.db).write(
    owner,
    leagueId,
    first.round.id,
    ids.map((playerId, i) => ({ playerId, valueTenths: values[i]!, goals: null, assists: null }))
  );
  if (!result.ok) throw new Error('grades');
};

const roomRatings = async (d1: TestD1, roomId: string) =>
  (
    await d1.db
      .prepare('SELECT name, rating_tenths FROM room_players WHERE room_id = ? ORDER BY position')
      .bind(roomId)
      .all()
  ).results;

describe('balanced draw end to end', () => {
  it('flag on: the next round carries the averages, the game balances with them, nothing leaks', async () => {
    const d1 = await createTestD1();
    const league = await setup(d1, true);
    const ids = league.players.map((p) => p.id);
    await gradeFirstRound(d1, league.id, ids);

    const next = await round(d1, league.id);
    expect(JSON.stringify(next)).not.toMatch(/rating|average/i);
    expect(await roomRatings(d1, next.round.roomId)).toEqual([
      { name: 'A', rating_tenths: 90 },
      { name: 'B', rating_tenths: 10 },
      { name: 'C', rating_tenths: 90 },
      { name: 'D', rating_tenths: 10 },
    ]);

    const games = new GameRepository(d1.db);
    const room = await new RoomRepository(d1.db).findById(next.round.roomId);
    expect(JSON.stringify(room)).not.toMatch(/rating/i);
    const started = await games.createFromRoom(next.round.roomId, room!.players);
    if (!started.ok) throw new Error('game');
    expect(JSON.stringify(started)).not.toMatch(/rating/i);
    for (let i = 0; i < 20; i++) {
      const sorted = await games.sort(started.data.id);
      expect(JSON.stringify(sorted)).not.toMatch(/rating/i);
      for (const team of sorted!.teams) {
        expect(team.players.filter((p) => p.name === 'A' || p.name === 'C')).toHaveLength(1);
      }
    }
  });

  it('flag off: the next round writes no rating', async () => {
    const d1 = await createTestD1();
    const league = await setup(d1, false);
    await gradeFirstRound(
      d1,
      league.id,
      league.players.map((p) => p.id)
    );
    const next = await round(d1, league.id);
    const rows = await roomRatings(d1, next.round.roomId);
    expect(rows.map((r) => (r as { rating_tenths: number | null }).rating_tenths)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
});
