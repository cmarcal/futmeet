import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { roomRoutes } from '../index.js';

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440000';
const ROOM = 'a'.repeat(21);

const EMPTY_DETAILS = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

const ok = (status: 200 | 201 = 200) => vi.fn(async (c: Context) => c.json({}, status));
const empty = () => vi.fn(async (c: Context) => c.body(null, 204));

const buildController = () => ({
  createRoom: ok(201),
  getRoom: ok(),
  updateDetails: ok(),
  addPlayer: ok(201),
  togglePriority: ok(),
  setRole: ok(),
  removePlayer: empty(),
  reorderPlayers: ok(),
  clearPlayers: empty(),
  startGame: ok(201),
});

const build = (createLimit?: ReturnType<typeof vi.fn>) => {
  const controller = buildController();
  const limit = createLimit ?? vi.fn(async (_c: Context, next: () => Promise<void>) => next());
  const app = new Hono<AppEnv>();
  app.route('/rooms', roomRoutes(controller as never, limit as never));
  return { app, controller, limit };
};

const send = (
  app: Hono<AppEnv>,
  method: string,
  path: string,
  body?: unknown
): Response | Promise<Response> =>
  app.request(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });

describe('room routes: valid requests reach the controller', () => {
  it.each([
    ['POST', '/rooms', undefined, 'createRoom', 201],
    ['GET', `/rooms/${ROOM}`, undefined, 'getRoom', 200],
    ['PUT', `/rooms/${ROOM}/details`, EMPTY_DETAILS, 'updateDetails', 200],
    ['POST', `/rooms/${ROOM}/players`, { name: 'Alice' }, 'addPlayer', 201],
    ['PATCH', `/rooms/${ROOM}/players/${VALID_UUID}`, undefined, 'togglePriority', 200],
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, { role: 'defender' }, 'setRole', 200],
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, { role: null }, 'setRole', 200],
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, { role: 'goalkeeper' }, 'setRole', 200],
    ['POST', `/rooms/${ROOM}/players`, { name: 'Alice', role: 'goalkeeper' }, 'addPlayer', 201],
    ['POST', `/rooms/${ROOM}/players`, { name: 'Alice', role: 'attacker' }, 'addPlayer', 201],
    ['DELETE', `/rooms/${ROOM}/players/${VALID_UUID}`, undefined, 'removePlayer', 204],
    ['POST', `/rooms/${ROOM}/players/reorder`, { fromIndex: 0, toIndex: 1 }, 'reorderPlayers', 200],
    ['DELETE', `/rooms/${ROOM}/players`, undefined, 'clearPlayers', 204],
    ['POST', `/rooms/${ROOM}/start`, undefined, 'startGame', 201],
  ] as const)('%s %s calls %s', async (method, path, body, handler, status) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(status);
    expect(controller[handler]).toHaveBeenCalledOnce();
  });
});

describe('room routes: param validation', () => {
  const tooLong = 'a'.repeat(22);

  it.each([
    ['GET', `/rooms/${tooLong}`],
    ['GET', '/rooms/short'],
    ['PATCH', `/rooms/${tooLong}/players/${VALID_UUID}`],
    ['PATCH', `/rooms/${ROOM}/players/not-a-uuid`],
    ['DELETE', `/rooms/${ROOM}/players/not-a-uuid`],
    ['DELETE', `/rooms/${tooLong}/players`],
    ['POST', `/rooms/${tooLong}/start`],
  ])('%s %s answers 400 VALIDATION_ERROR and skips the controller', async (method, path) => {
    const { app, controller } = build();
    const res = await send(app, method, path);
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
    for (const handler of Object.values(controller)) expect(handler).not.toHaveBeenCalled();
  });
});

describe('room routes: body validation', () => {
  it.each([
    ['POST', `/rooms/${'a'.repeat(22)}/players`, { name: 'Alice' }],
    ['POST', `/rooms/${ROOM}/players`, {}],
    ['POST', `/rooms/${ROOM}/players`, { name: '' }],
    ['POST', `/rooms/${ROOM}/players`, { name: 'a'.repeat(51) }],
    ['POST', `/rooms/${ROOM}/players`, { name: 'a', notes: 'n'.repeat(501) }],
    ['POST', `/rooms/${ROOM}/players/reorder`, { fromIndex: 0 }],
    ['POST', `/rooms/${ROOM}/players/reorder`, { fromIndex: -1, toIndex: 0 }],
    ['POST', `/rooms/${ROOM}/players/reorder`, { fromIndex: 0.5, toIndex: 1 }],
  ])('%s %s with %j answers 400', async (method, path, body) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(400);
    expect(controller.addPlayer).not.toHaveBeenCalled();
    expect(controller.reorderPlayers).not.toHaveBeenCalled();
  });

  it('accepts the maximum name and notes lengths', async () => {
    const { app, controller } = build();
    const res = await send(app, 'POST', `/rooms/${ROOM}/players`, {
      name: 'a'.repeat(50),
      notes: 'n'.repeat(500),
    });
    expect(res.status).toBe(201);
    expect(controller.addPlayer).toHaveBeenCalledOnce();
  });
});

describe('room routes: details body validation', () => {
  it.each([
    ['a non-https link', { ...EMPTY_DETAILS, mapUrl: 'http://maps.example.com' }],
    ['a negative price', { ...EMPTY_DETAILS, costPerPlayerCents: -1 }],
    ['a fractional price', { ...EMPTY_DETAILS, costPerPlayerCents: 10.5 }],
    ['maxPlayers of 1', { ...EMPTY_DETAILS, maxPlayers: 1 }],
    ['maxPlayers of 101', { ...EMPTY_DETAILS, maxPlayers: 101 }],
    ['an overlong place', { ...EMPTY_DETAILS, placeName: 'a'.repeat(101) }],
    ['a bad date', { ...EMPTY_DETAILS, date: '2026-02-30' }],
    ['a bad time', { ...EMPTY_DETAILS, time: '25:00' }],
    ['an empty body', {}],
  ])('PUT details with %s answers 400 and skips the controller', async (_name, body) => {
    const { app, controller } = build();
    const res = await send(app, 'PUT', `/rooms/${ROOM}/details`, body);
    expect(res.status).toBe(400);
    expect(controller.updateDetails).not.toHaveBeenCalled();
  });

  it('answers 400 for a bad room id', async () => {
    const { app, controller } = build();
    const res = await send(app, 'PUT', '/rooms/short/details', EMPTY_DETAILS);
    expect(res.status).toBe(400);
    expect(controller.updateDetails).not.toHaveBeenCalled();
  });
});

describe('room routes: create limiter', () => {
  it('runs on POST /rooms and POST /rooms/:roomId/start only', async () => {
    const { app, limit } = build();
    await send(app, 'POST', '/rooms');
    await send(app, 'POST', `/rooms/${ROOM}/start`);
    expect(limit).toHaveBeenCalledTimes(2);
    await send(app, 'GET', `/rooms/${ROOM}`);
    await send(app, 'POST', `/rooms/${ROOM}/players`, { name: 'A' });
    expect(limit).toHaveBeenCalledTimes(2);
  });

  it('stops the request when the limiter rejects', async () => {
    const limit = vi.fn(async (c: Context) => c.json({ code: 'RATE_LIMITED' }, 429));
    const { app, controller } = build(limit);
    const res = await send(app, 'POST', '/rooms');
    expect(res.status).toBe(429);
    expect(controller.createRoom).not.toHaveBeenCalled();
  });
});

describe('room routes: role validation', () => {
  it.each([
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, { role: 'keeper' }],
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, {}],
    ['PUT', `/rooms/${ROOM}/players/${VALID_UUID}/role`, { role: '' }],
    ['PUT', `/rooms/${ROOM}/players/not-a-uuid/role`, { role: 'defender' }],
    ['PUT', `/rooms/short/players/${VALID_UUID}/role`, { role: 'defender' }],
    ['POST', `/rooms/${ROOM}/players`, { name: 'Alice', role: 'keeper' }],
  ])('%s %s with %j answers 400 VALIDATION_ERROR', async (method, path, body) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
    expect(controller.setRole).not.toHaveBeenCalled();
    expect(controller.addPlayer).not.toHaveBeenCalled();
  });
});
