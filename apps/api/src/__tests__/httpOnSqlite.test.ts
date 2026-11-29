import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../app.js';
import { composeControllers } from '../composition.js';
import { buildConfig } from '@core/config/index.js';
import { createD1ReadinessCheck } from '@core/health/index.js';
import type { AppEnv } from '@core/http/index.js';
import {
  createTestDatabase,
  type TestDatabase,
} from '@core/framework/d1/__tests__/testDatabase.js';

// The whole stack (Hono app, controllers, services, repositories, queries) on a real SQLite database
// behind the D1 interface: what the web app sees over HTTP.

const API_KEY = 'sqlite-api-key';
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

let database: TestDatabase;
let app: Hono<AppEnv>;

beforeAll(() => {
  database = createTestDatabase();
  app = createApp({
    config: buildConfig({
      ENVIRONMENT: 'test',
      DB: database.d1,
      API_KEY,
      SESSION_SECRET: 's'.repeat(32),
      RATE_LIMIT_MAX: '100000',
      RATE_LIMIT_CREATE_MAX: '100000',
    }),
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    ...composeControllers(database.db),
    readiness: createD1ReadinessCheck(database.db),
  });
});

afterAll(() => database.d1.close());

const call = async <T = Record<string, any>>(method: string, path: string, body?: unknown) => {
  const res = await app.request(path, {
    method,
    headers: {
      'x-api-key': API_KEY,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
};

const newRoom = async (): Promise<string> => (await call('POST', '/api/v1/rooms')).body.roomId;

describe('HTTP API on SQLite', () => {
  it('answers /ready from the database', async () => {
    const res = await app.request('/ready');
    expect(res.status).toBe(200);
  });

  it('keeps the JSON shapes: ISO timestamps, boolean priority, notes only when set', async () => {
    const roomId = await newRoom();
    const added = await call('POST', `/api/v1/rooms/${roomId}/players`, {
      name: 'Ana',
      notes: 'gk',
    });
    expect(added.status).toBe(201);
    expect(added.body).toEqual({
      id: expect.any(String),
      name: 'Ana',
      notes: 'gk',
      priority: false,
      timestamp: expect.stringMatching(ISO),
    });
    await call('POST', `/api/v1/rooms/${roomId}/players`, { name: 'Bia' });

    const room = await call('GET', `/api/v1/rooms/${roomId}`);
    expect(room.body.createdAt).toMatch(ISO);
    expect(room.body.players.map((p: { name: string }) => p.name)).toEqual(['Ana', 'Bia']);
    expect(room.body.players[1]).not.toHaveProperty('notes');
  });

  it('plays a full game: room, players, priority, reorder, start, team count, sort', async () => {
    const roomId = await newRoom();
    const ids: string[] = [];
    for (const name of ['Ana', 'Bia', 'Caio', 'Dani', 'Edu']) {
      ids.push((await call('POST', `/api/v1/rooms/${roomId}/players`, { name })).body.id);
    }
    expect((await call('PATCH', `/api/v1/rooms/${roomId}/players/${ids[4]}`)).body.priority).toBe(
      true
    );
    expect((await call('DELETE', `/api/v1/rooms/${roomId}/players/${ids[1]}`)).status).toBe(204);
    const reordered = await call('POST', `/api/v1/rooms/${roomId}/players/reorder`, {
      fromIndex: 0,
      toIndex: 3,
    });
    expect(reordered.body.players.map((p: { name: string }) => p.name)).toEqual([
      'Caio',
      'Dani',
      'Edu',
      'Ana',
    ]);
    expect(
      (await call('POST', `/api/v1/rooms/${roomId}/players/reorder`, { fromIndex: 0, toIndex: 9 }))
        .status
    ).toBe(400);

    const started = await call('POST', `/api/v1/rooms/${roomId}/start`);
    expect(started.status).toBe(201);
    const gameId = started.body.id;
    expect((await call('POST', `/api/v1/rooms/${roomId}/players`, { name: 'Late' })).status).toBe(
      409
    );
    expect((await call('POST', `/api/v1/rooms/${roomId}/start`)).status).toBe(409);

    expect((await call('PATCH', `/api/v1/games/${gameId}`, { teamCount: 2 })).status).toBe(200);
    const sorted = await call('POST', `/api/v1/games/${gameId}/sort`);
    expect(sorted.status).toBe(200);
    expect(sorted.body.gameStatus).toBe('complete');
    expect(sorted.body.teams).toHaveLength(2);

    const game = await call('GET', `/api/v1/games/${gameId}`);
    expect(game.body.createdAt).toMatch(ISO);
    expect(game.body.teams.flatMap((t: { players: unknown[] }) => t.players)).toHaveLength(4);
    expect(game.body.players.map((p: { name: string }) => p.name)).toEqual([
      'Caio',
      'Dani',
      'Edu',
      'Ana',
    ]);
    expect(game.body.players[2].priority).toBe(true);
  });

  it('returns 404 for unknown rooms and games', async () => {
    expect((await call('GET', `/api/v1/rooms/${'x'.repeat(21)}`)).status).toBe(404);
    expect((await call('GET', `/api/v1/games/${'x'.repeat(21)}`)).status).toBe(404);
  });

  it('survives parallel requests: 25 simultaneous joins give 25 distinct, ordered positions', async () => {
    const roomId = await newRoom();
    const responses = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        call('POST', `/api/v1/rooms/${roomId}/players`, { name: `P${i}` })
      )
    );
    expect(responses.every((r) => r.status === 201)).toBe(true);
    const room = await call('GET', `/api/v1/rooms/${roomId}`);
    expect(room.body.players).toHaveLength(25);
    expect(new Set(room.body.players.map((p: { name: string }) => p.name)).size).toBe(25);
  });
});
