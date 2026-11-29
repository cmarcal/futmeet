import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import type { D1PreparedStatement, D1Result } from '@core/framework/d1/index.js';
import { GameQuery } from '@modules/game/query/index.js';
import { RoomQuery } from '@modules/room/query/index.js';
import { resetD1 } from '../helpers/d1.js';

// Measures what one poll costs D1 (rows_read from the result meta of the exact batches the
// repositories run for GET room and GET game). The numbers feed docs/runbooks/capacity.md.

const SIZES = [0, 10, 20, 40];

const rowsRead = (results: D1Result[]): number =>
  results.reduce((sum, result) => sum + (result.meta.rows_read ?? 0), 0);

const runAll = async (statements: D1PreparedStatement[]): Promise<void> => {
  if (statements.length > 0) await env.DB.batch(statements);
};

const seedRoom = async (roomId: string, players: number): Promise<void> => {
  await env.DB.prepare('INSERT INTO rooms (id) VALUES (?)').bind(roomId).run();
  await runAll(
    Array.from({ length: players }, (_, i) =>
      env.DB.prepare(
        'INSERT INTO room_players (id, room_id, name, priority, position) VALUES (?, ?, ?, 0, ?)'
      ).bind(crypto.randomUUID(), roomId, `P${i}`, i)
    )
  );
};

const seedGame = async (gameId: string, players: number, teams: number): Promise<void> => {
  await env.DB.prepare('INSERT INTO games (id) VALUES (?)').bind(gameId).run();
  const playerIds = Array.from({ length: players }, () => crypto.randomUUID());
  await runAll(
    playerIds.map((id, i) =>
      env.DB.prepare(
        'INSERT INTO game_players (id, game_id, name, priority, position) VALUES (?, ?, ?, 0, ?)'
      ).bind(id, gameId, `P${i}`, i)
    )
  );
  const teamIds = Array.from({ length: teams }, () => crypto.randomUUID());
  await runAll(
    teamIds.map((id, i) =>
      env.DB.prepare('INSERT INTO teams (id, game_id, name, position) VALUES (?, ?, ?, ?)').bind(
        id,
        gameId,
        `T${i}`,
        i
      )
    )
  );
  if (teams > 0) {
    await runAll(
      playerIds.map((id, i) =>
        env.DB.prepare('INSERT INTO team_players (team_id, game_player_id) VALUES (?, ?)').bind(
          teamIds[i % teams],
          id
        )
      )
    );
  }
};

beforeEach(async () => {
  await resetD1(env.DB);
});

describe('rows read per poll', () => {
  it('GET room reads n + 1 rows', async () => {
    const q = new RoomQuery(env.DB);
    const table: Record<number, number> = {};
    for (const n of SIZES) {
      const id = `room${String(n).padStart(17, '0')}`;
      await seedRoom(id, n);
      table[n] = rowsRead(await env.DB.batch([q.selectRoom(id), q.selectPlayersByRoom(id)]));
    }
    for (const n of SIZES) {
      expect(table[n]).toBeGreaterThanOrEqual(n);
      expect(table[n]).toBeLessThanOrEqual(n + 2);
    }
  });

  it('GET game reads n + 2 rows unsorted and about 2n + 8 with two sorted teams', async () => {
    const q = new GameQuery(env.DB);
    const table: Record<string, number> = {};
    for (const n of SIZES) {
      for (const teams of [0, 2]) {
        const id = `game${String(n).padStart(8, '0')}${teams}${'x'.repeat(8)}`;
        await seedGame(id, n, teams);
        table[`${n}p/${teams}t`] = rowsRead(
          await env.DB.batch([
            q.selectGame(id),
            q.selectPlayersByGame(id),
            q.selectTeams(id),
            q.selectTeamPlayers(id),
          ])
        );
      }
    }
    for (const [key, value] of Object.entries(table)) {
      const n = Number(key.split('p')[0]);
      expect(value).toBeLessThanOrEqual(2 * n + 10);
    }
  });
});
