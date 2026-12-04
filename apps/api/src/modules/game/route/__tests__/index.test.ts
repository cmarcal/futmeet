import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { gameRoutes } from '../index.js';

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440000';
const GAME = 'g'.repeat(21);
const TOO_LONG = 'g'.repeat(22);

const ok = (status: 200 | 201 = 200) => vi.fn(async (c: Context) => c.json({}, status));

const buildController = () => ({
  createGame: ok(201),
  getGame: ok(),
  addPlayer: ok(201),
  togglePriority: ok(),
  setRole: ok(),
  removePlayer: vi.fn(async (c: Context) => c.body(null, 204)),
  reorderPlayers: ok(),
  setTeamCount: ok(),
  sortTeams: ok(),
});

const build = () => {
  const controller = buildController();
  const app = new Hono<AppEnv>();
  app.route('/games', gameRoutes(controller as never));
  return { app, controller };
};

const send = (app: Hono<AppEnv>, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });

describe('game routes: valid requests reach the controller', () => {
  it.each([
    ['POST', '/games', undefined, 'createGame', 201],
    ['GET', `/games/${GAME}`, undefined, 'getGame', 200],
    ['POST', `/games/${GAME}/players`, { name: 'Bob' }, 'addPlayer', 201],
    ['PATCH', `/games/${GAME}/players/${VALID_UUID}`, undefined, 'togglePriority', 200],
    ['PUT', `/games/${GAME}/players/${VALID_UUID}/role`, { role: 'defender' }, 'setRole', 200],
    ['PUT', `/games/${GAME}/players/${VALID_UUID}/role`, { role: null }, 'setRole', 200],
    ['PUT', `/games/${GAME}/players/${VALID_UUID}/role`, { role: 'goalkeeper' }, 'setRole', 200],
    ['POST', `/games/${GAME}/players`, { name: 'Bob', role: 'goalkeeper' }, 'addPlayer', 201],
    ['POST', `/games/${GAME}/players`, { name: 'Bob', role: 'attacker' }, 'addPlayer', 201],
    ['DELETE', `/games/${GAME}/players/${VALID_UUID}`, undefined, 'removePlayer', 204],
    ['POST', `/games/${GAME}/players/reorder`, { fromIndex: 0, toIndex: 1 }, 'reorderPlayers', 200],
    ['PATCH', `/games/${GAME}`, { teamCount: 2 }, 'setTeamCount', 200],
    ['PATCH', `/games/${GAME}`, { teamCount: 10 }, 'setTeamCount', 200],
    ['POST', `/games/${GAME}/sort`, undefined, 'sortTeams', 200],
    ['POST', `/games/${GAME}/sort?playersPerTeam=6`, undefined, 'sortTeams', 200],
  ] as const)('%s %s calls %s', async (method, path, body, handler, status) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(status);
    expect(controller[handler]).toHaveBeenCalledOnce();
  });
});

describe('game routes: validation answers 400 VALIDATION_ERROR and skips the controller', () => {
  it.each([
    ['GET', `/games/${TOO_LONG}`, undefined],
    ['GET', '/games/short', undefined],
    ['POST', `/games/${TOO_LONG}/players`, { name: 'Bob' }],
    ['POST', `/games/${GAME}/players`, {}],
    ['POST', `/games/${GAME}/players`, { name: '' }],
    ['POST', `/games/${GAME}/players`, { name: 'a'.repeat(51) }],
    ['POST', `/games/${GAME}/players`, { name: 'a', notes: 'n'.repeat(501) }],
    ['PATCH', `/games/${GAME}/players/not-a-uuid`, undefined],
    ['DELETE', `/games/${GAME}/players/not-a-uuid`, undefined],
    ['DELETE', `/games/${TOO_LONG}/players/${VALID_UUID}`, undefined],
    ['POST', `/games/${GAME}/players/reorder`, { fromIndex: 0 }],
    ['POST', `/games/${GAME}/players/reorder`, { fromIndex: -1, toIndex: 0 }],
    ['PATCH', `/games/${GAME}`, {}],
    ['PATCH', `/games/${GAME}`, { teamCount: 1 }],
    ['PATCH', `/games/${GAME}`, { teamCount: 11 }],
    ['PATCH', `/games/${GAME}`, { teamCount: 2.5 }],
    ['PATCH', `/games/${TOO_LONG}`, { teamCount: 2 }],
    ['POST', `/games/${TOO_LONG}/sort`, undefined],
    ['POST', `/games/${GAME}/sort?playersPerTeam=0`, undefined],
    ['POST', `/games/${GAME}/sort?playersPerTeam=16`, undefined],
    ['POST', `/games/${GAME}/sort?playersPerTeam=abc`, undefined],
  ])('%s %s with %j', async (method, path, body) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
    for (const handler of Object.values(controller)) expect(handler).not.toHaveBeenCalled();
  });
});

describe('game routes: role validation', () => {
  it.each([
    ['PUT', `/games/${GAME}/players/${VALID_UUID}/role`, { role: 'keeper' }],
    ['PUT', `/games/${GAME}/players/${VALID_UUID}/role`, {}],
    ['PUT', `/games/${GAME}/players/not-a-uuid/role`, { role: 'defender' }],
    ['PUT', `/games/short/players/${VALID_UUID}/role`, { role: 'defender' }],
    ['POST', `/games/${GAME}/players`, { name: 'Bob', role: 'keeper' }],
  ])('%s %s with %j answers 400 VALIDATION_ERROR', async (method, path, body) => {
    const { app, controller } = build();
    const res = await send(app, method, path, body);
    expect(res.status).toBe(400);
    expect(((await res.json()) as Record<string, unknown>).code).toBe('VALIDATION_ERROR');
    expect(controller.setRole).not.toHaveBeenCalled();
    expect(controller.addPlayer).not.toHaveBeenCalled();
  });
});
