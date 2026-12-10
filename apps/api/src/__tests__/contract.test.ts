import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Hono } from 'hono';
import { createApp } from '../app.js';
import { buildConfig } from '@core/config/index.js';
import type { AppEnv } from '@core/http/index.js';
import { RoomService } from '@modules/room/service/index.js';
import { RoomController } from '@modules/room/controller/index.js';
import { GameService } from '@modules/game/service/index.js';
import { GameController } from '@modules/game/controller/index.js';
import { FlagService } from '@modules/flags/service/index.js';
import { FlagController } from '@modules/flags/controller/index.js';

// Wire contract of the HTTP layer (paths, methods, status codes, JSON bodies) that apps/web depends on.
// Real app, controllers and services; only the repositories are fakes.

const API_KEY = 'contract-api-key';
const ROOM = 'r'.repeat(21);
const GAME = 'g'.repeat(21);
const PLAYER = '550e8400-e29b-41d4-a716-446655440000';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const player = { id: PLAYER, name: 'Alice', priority: false, position: 0 };
const details = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const room = { id: ROOM, players: [player], createdAt: CREATED_AT, gameId: null, details };
const game = { id: GAME, status: 'setup', teamCount: 2, players: [player], teams: [] };

const roomRepo = {
  create: vi.fn(),
  findById: vi.fn(),
  addPlayer: vi.fn(),
  removePlayer: vi.fn(),
  setPriority: vi.fn(),
  reorder: vi.fn(),
  clearPlayers: vi.fn(),
};
const gameRepo = {
  create: vi.fn(),
  findById: vi.fn(),
  createFromRoom: vi.fn(),
  findByRoomId: vi.fn(),
  addPlayer: vi.fn(),
  removePlayer: vi.fn(),
  setPriority: vi.fn(),
  reorder: vi.fn(),
  setTeamCount: vi.fn(),
  sort: vi.fn(),
};

const flagRepo = { findAll: vi.fn() };

const silent = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

const build = (): Hono<AppEnv> =>
  createApp({
    config: buildConfig({
      ENVIRONMENT: 'test',
      API_KEY,
      SESSION_SECRET: 's'.repeat(32),
    }),
    logger: silent,
    roomController: new RoomController(new RoomService(roomRepo as never, gameRepo as never)),
    gameController: new GameController(new GameService(gameRepo as never)),
    flagController: new FlagController(new FlagService(flagRepo as never)),
    authController: {} as never,
    leagueController: {} as never,
    leagueRoundController: {} as never,
    leagueScoreController: {} as never,
    leagueShareController: { requireEnabled: async () => undefined } as never,
    readiness: { check: vi.fn().mockResolvedValue(undefined) },
    rateLimits: {},
  });

let app: Hono<AppEnv>;

const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method,
    headers: {
      'x-api-key': API_KEY,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

beforeEach(() => {
  vi.resetAllMocks();
  app = build();
});

describe('contract: operational routes', () => {
  it('GET /health -> 200 { status: "ok" } without credentials', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual({ status: 'ok' });
    expect(res.headers.get('content-type')).toMatch(/^application\/json/);
    expect(res.headers.get('x-request-id')).toBeTruthy();
  });

  it('GET /ready -> 200 { status: "ready" } without credentials', async () => {
    const res = await app.request('/ready');
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual({ status: 'ready' });
  });

  it('POST /api/v1/session -> 204, empty body, fm_session cookie', async () => {
    const res = await app.request('/api/v1/session', { method: 'POST' });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(res.headers.get('set-cookie')).toMatch(/^fm_session=.+; HttpOnly; .*SameSite=Lax/);
  });

  it('a session cookie authenticates API calls', async () => {
    const session = await app.request('/api/v1/session', { method: 'POST' });
    const cookie = (session.headers.get('set-cookie') ?? '').split(';')[0]!;
    roomRepo.findById.mockResolvedValue(room);
    const res = await app.request(`/api/v1/rooms/${ROOM}`, { headers: { cookie } });
    expect(res.status).toBe(200);
  });

  it('unauthenticated API call -> 401 { code, message }', async () => {
    const res = await app.request(`/api/v1/rooms/${ROOM}`);
    expect(res.status).toBe(401);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      code: 'UNAUTHORIZED',
      message: 'Invalid or missing session or API key',
    });
  });

  it('unknown route -> 404 in the Fastify shape', async () => {
    const res = await call('GET', '/api/v1/nope');
    expect(res.status).toBe(404);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      message: 'Route GET:/api/v1/nope not found',
      error: 'Not Found',
      statusCode: 404,
    });
  });
});

describe('contract: /api/v1/rooms', () => {
  it('POST / -> 201 { roomId }', async () => {
    roomRepo.create.mockResolvedValue(room);
    const res = await call('POST', '/api/v1/rooms');
    expect(res.status).toBe(201);
    expect((await res.json()) as Record<string, unknown>).toEqual({ roomId: ROOM });
  });

  it('GET /:roomId -> 200 room with ISO createdAt', async () => {
    roomRepo.findById.mockResolvedValue(room);
    const res = await call('GET', `/api/v1/rooms/${ROOM}`);
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      ...room,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('GET /:roomId unknown -> 404 ROOM_NOT_FOUND', async () => {
    roomRepo.findById.mockResolvedValue(null);
    const res = await call('GET', `/api/v1/rooms/${ROOM}`);
    expect(res.status).toBe(404);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      code: 'ROOM_NOT_FOUND',
      message: `Room '${ROOM}' not found`,
    });
  });

  it('GET /:roomId malformed id -> 400 VALIDATION_ERROR', async () => {
    const res = await call('GET', '/api/v1/rooms/short');
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
  });

  it('POST /:roomId/players -> 201 player', async () => {
    roomRepo.addPlayer.mockResolvedValue({ ok: true, data: player });
    const res = await call('POST', `/api/v1/rooms/${ROOM}/players`, { name: 'Alice' });
    expect(res.status).toBe(201);
    expect((await res.json()) as Record<string, unknown>).toEqual(player);
  });

  it('POST /:roomId/players invalid body -> 400 VALIDATION_ERROR', async () => {
    const res = await call('POST', `/api/v1/rooms/${ROOM}/players`, { name: '' });
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
  });

  it('POST /:roomId/players on a started room -> 409 ROOM_ALREADY_STARTED', async () => {
    roomRepo.addPlayer.mockResolvedValue({ ok: false, reason: 'room_already_started' });
    const res = await call('POST', `/api/v1/rooms/${ROOM}/players`, { name: 'Alice' });
    expect(res.status).toBe(409);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('ROOM_ALREADY_STARTED');
  });

  it('PATCH /:roomId/players/:playerId -> 200 toggled player', async () => {
    roomRepo.findById.mockResolvedValue(room);
    roomRepo.setPriority.mockResolvedValue({ ok: true, data: { ...player, priority: true } });
    const res = await call('PATCH', `/api/v1/rooms/${ROOM}/players/${PLAYER}`);
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual({ ...player, priority: true });
  });

  it('DELETE /:roomId/players/:playerId -> 204 empty', async () => {
    roomRepo.removePlayer.mockResolvedValue({ ok: true, data: undefined });
    const res = await call('DELETE', `/api/v1/rooms/${ROOM}/players/${PLAYER}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('POST /:roomId/players/reorder -> 200 room', async () => {
    roomRepo.reorder.mockResolvedValue({ ok: true, data: undefined });
    roomRepo.findById.mockResolvedValue(room);
    const res = await call('POST', `/api/v1/rooms/${ROOM}/players/reorder`, {
      fromIndex: 0,
      toIndex: 0,
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as Record<string, unknown>).id).toBe(ROOM);
  });

  it('POST /:roomId/players/reorder with bad indices -> 400 INVALID_REORDER_INDICES', async () => {
    roomRepo.reorder.mockResolvedValue({ ok: false, reason: 'invalid_indices' });
    const res = await call('POST', `/api/v1/rooms/${ROOM}/players/reorder`, {
      fromIndex: 0,
      toIndex: 9,
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('INVALID_REORDER_INDICES');
  });

  it('DELETE /:roomId/players -> 204 empty', async () => {
    roomRepo.clearPlayers.mockResolvedValue({ ok: true, data: undefined });
    const res = await call('DELETE', `/api/v1/rooms/${ROOM}/players`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('POST /:roomId/start -> 201 game', async () => {
    roomRepo.findById.mockResolvedValue(room);
    gameRepo.createFromRoom.mockResolvedValue({ ok: true, data: game });
    const res = await call('POST', `/api/v1/rooms/${ROOM}/start`);
    expect(res.status).toBe(201);
    expect((await res.json()) as Record<string, unknown>).toEqual(game);
  });

  it('POST /:roomId/start on a started room -> 200 with the existing game', async () => {
    roomRepo.findById.mockResolvedValue(room);
    gameRepo.createFromRoom.mockResolvedValue({ ok: false, reason: 'room_already_started' });
    gameRepo.findByRoomId.mockResolvedValue(game);
    const res = await call('POST', `/api/v1/rooms/${ROOM}/start`);
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual(game);
  });

  it('a write from a foreign Origin -> 403 FORBIDDEN_ORIGIN', async () => {
    const res = await call('POST', '/api/v1/rooms', undefined, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      code: 'FORBIDDEN_ORIGIN',
      message: 'Origin not allowed',
    });
  });

  it('an unexpected error -> 500 INTERNAL_ERROR without leaking details', async () => {
    roomRepo.findById.mockRejectedValue(new Error('connection string leaked'));
    const res = await call('GET', `/api/v1/rooms/${ROOM}`);
    expect(res.status).toBe(500);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  });
});

describe('contract: /api/v1/flags', () => {
  it('GET / -> 200 { name: boolean }', async () => {
    flagRepo.findAll.mockResolvedValue({ waitlist: true, chat: false });
    const res = await call('GET', '/api/v1/flags');
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual({ waitlist: true, chat: false });
  });

  it('GET / -> 200 {} when no flag is stored', async () => {
    flagRepo.findAll.mockResolvedValue({});
    const res = await call('GET', '/api/v1/flags');
    expect((await res.json()) as Record<string, unknown>).toEqual({});
  });

  it('a repository failure -> 500 INTERNAL_ERROR without leaking details', async () => {
    flagRepo.findAll.mockRejectedValue(new Error('no such table: feature_flags'));
    const res = await call('GET', '/api/v1/flags');
    expect(res.status).toBe(500);
    expect((await res.json()) as Record<string, unknown>).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s is not served', async (method) => {
    const res = await call(method, '/api/v1/flags', {});
    expect([404, 405]).toContain(res.status);
    expect(flagRepo.findAll).not.toHaveBeenCalled();
  });
});

describe('contract: /api/v1/games', () => {
  it('POST / -> 201 { gameId }', async () => {
    gameRepo.create.mockResolvedValue(game);
    const res = await call('POST', '/api/v1/games');
    expect(res.status).toBe(201);
    expect((await res.json()) as Record<string, unknown>).toEqual({ gameId: GAME });
  });

  it('GET /:gameId -> 200 game', async () => {
    gameRepo.findById.mockResolvedValue(game);
    const res = await call('GET', `/api/v1/games/${GAME}`);
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual(game);
  });

  it('GET /:gameId unknown -> 404 GAME_NOT_FOUND', async () => {
    gameRepo.findById.mockResolvedValue(null);
    const res = await call('GET', `/api/v1/games/${GAME}`);
    expect(res.status).toBe(404);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('GAME_NOT_FOUND');
  });

  it('POST /:gameId/players -> 201 player', async () => {
    gameRepo.findById.mockResolvedValue(game);
    gameRepo.addPlayer.mockResolvedValue(player);
    const res = await call('POST', `/api/v1/games/${GAME}/players`, { name: 'Alice', notes: 'n' });
    expect(res.status).toBe(201);
    expect((await res.json()) as Record<string, unknown>).toEqual(player);
  });

  it('PATCH /:gameId/players/:playerId -> 200 toggled player', async () => {
    gameRepo.findById.mockResolvedValue(game);
    gameRepo.setPriority.mockResolvedValue({ ...player, priority: true });
    const res = await call('PATCH', `/api/v1/games/${GAME}/players/${PLAYER}`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Record<string, unknown>).priority).toBe(true);
  });

  it('DELETE /:gameId/players/:playerId -> 204 empty', async () => {
    gameRepo.findById.mockResolvedValue(game);
    gameRepo.removePlayer.mockResolvedValue(true);
    const res = await call('DELETE', `/api/v1/games/${GAME}/players/${PLAYER}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });

  it('POST /:gameId/players/reorder -> 200 game', async () => {
    gameRepo.reorder.mockResolvedValue(true);
    gameRepo.findById.mockResolvedValue(game);
    const res = await call('POST', `/api/v1/games/${GAME}/players/reorder`, {
      fromIndex: 0,
      toIndex: 0,
    });
    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toEqual(game);
  });

  it('PATCH /:gameId -> 200 game with the new teamCount', async () => {
    gameRepo.setTeamCount.mockResolvedValue({ ...game, teamCount: 4 });
    const res = await call('PATCH', `/api/v1/games/${GAME}`, { teamCount: 4 });
    expect(res.status).toBe(200);
    expect(((await res.json()) as Record<string, unknown>).teamCount).toBe(4);
  });

  it('PATCH /:gameId teamCount out of range -> 400 VALIDATION_ERROR', async () => {
    const res = await call('PATCH', `/api/v1/games/${GAME}`, { teamCount: 11 });
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
  });

  it('POST /:gameId/sort -> 200 game', async () => {
    gameRepo.findById.mockResolvedValue(game);
    gameRepo.sort.mockResolvedValue({ ...game, status: 'complete' });
    const res = await call('POST', `/api/v1/games/${GAME}/sort`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as Record<string, unknown>).status).toBe('complete');
  });
});
