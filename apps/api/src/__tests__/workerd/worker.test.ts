import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { RoomRepository } from '@modules/room/repository/index.js';
import { resetD1 } from '../helpers/d1.js';
import { createSessionCookieValue, sign, verifySessionCookie } from '@core/security/session.js';

const SECRET = String(env.SESSION_SECRET);
const API_KEY = String(env.API_KEY);

let ipCounter = 0;
const nextIp = (): string => `10.0.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;

const call = (path: string, init: RequestInit = {}, ip = nextIp()): Promise<Response> => {
  const headers = new Headers(init.headers);
  headers.set('cf-connecting-ip', ip);
  return exports.default.fetch(new Request(`http://worker.test${path}`, { ...init, headers }));
};

const jsonInit = (method: string, body: unknown, headers: Record<string, string> = {}) => ({
  method,
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

const openSession = async (ip = nextIp()): Promise<{ cookie: string; ip: string }> => {
  const res = await call('/api/v1/session', { method: 'POST' }, ip);
  expect(res.status).toBe(204);
  return { cookie: (res.headers.get('set-cookie') ?? '').split(';')[0]!, ip };
};

const positionsOf = async (roomId: string): Promise<number[]> => {
  const { results } = await env.DB.prepare(
    'SELECT position FROM room_players WHERE room_id = ? ORDER BY position'
  )
    .bind(roomId)
    .all<{ position: number }>();
  return results.map((row) => row.position);
};

beforeEach(async () => {
  await resetD1(env.DB);
});

describe('Worker in workerd with a real local D1', () => {
  it('answers /health and /ready (ready runs SELECT 1 on D1)', async () => {
    const health = await call('/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
    const ready = await call('/ready');
    expect(ready.status).toBe(200);
  });

  it('runs the create-room flow end to end', async () => {
    const { cookie, ip } = await openSession();
    const created = await call('/api/v1/rooms', { method: 'POST', headers: { cookie } }, ip);
    expect(created.status).toBe(201);
    const { roomId } = (await created.json()) as { roomId: string };
    expect(roomId).toMatch(/^[A-Za-z0-9_-]{21}$/);

    for (const name of ['Ana', 'Bruno', 'Caio']) {
      const added = await call(
        `/api/v1/rooms/${roomId}/players`,
        jsonInit('POST', { name }, { cookie }),
        ip
      );
      expect(added.status).toBe(201);
    }

    const reorder = await call(
      `/api/v1/rooms/${roomId}/players/reorder`,
      jsonInit('POST', { fromIndex: 0, toIndex: 2 }, { cookie }),
      ip
    );
    expect(reorder.status).toBeLessThan(300);

    const read = await call(`/api/v1/rooms/${roomId}`, { headers: { cookie } }, ip);
    const room = (await read.json()) as { players: { name: string }[] };
    expect(room.players.map((p) => p.name)).toEqual(['Bruno', 'Caio', 'Ana']);
    expect(await positionsOf(roomId)).toEqual([0, 1, 2]);
  });

  it('starts a game from a room', async () => {
    const { cookie, ip } = await openSession();
    const created = await call('/api/v1/rooms', { method: 'POST', headers: { cookie } }, ip);
    const { roomId } = (await created.json()) as { roomId: string };
    await call(
      `/api/v1/rooms/${roomId}/players`,
      jsonInit('POST', { name: 'Ana' }, { cookie }),
      ip
    );
    const started = await call(
      `/api/v1/rooms/${roomId}/start`,
      { method: 'POST', headers: { cookie } },
      ip
    );
    expect(started.status).toBe(201);
    const { id: gameId } = (await started.json()) as { id: string };
    const game = await call(`/api/v1/games/${gameId}`, { headers: { cookie } }, ip);
    expect(game.status).toBe(200);
    expect(((await game.json()) as { players: unknown[] }).players).toHaveLength(1);
  });

  it('saves room details, shows them on the room and the game, and rejects changes after the start', async () => {
    const { cookie, ip } = await openSession();
    const created = await call('/api/v1/rooms', { method: 'POST', headers: { cookie } }, ip);
    const { roomId } = (await created.json()) as { roomId: string };
    const details = {
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra do Parque',
      mapUrl: 'https://maps.example.com/q',
      costPerPlayerCents: 12000,
      maxPlayers: 12,
    };
    const empty = {
      date: null,
      time: null,
      placeName: null,
      mapUrl: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    };
    const put = (id: string, body: unknown) =>
      call(`/api/v1/rooms/${id}/details`, jsonInit('PUT', body, { cookie }), ip);
    const detailsOf = async (res: Response) => ((await res.json()) as { details: unknown }).details;

    const before = await call(`/api/v1/rooms/${roomId}`, { headers: { cookie } }, ip);
    expect(await detailsOf(before)).toEqual(empty);

    const saved = await put(roomId, details);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual(details);
    const partial = { ...empty, placeName: 'So o local' };
    await put(roomId, partial);
    const partialRoom = await call(`/api/v1/rooms/${roomId}`, { headers: { cookie } }, ip);
    expect(await detailsOf(partialRoom)).toEqual(partial);
    await put(roomId, details);

    expect((await put(roomId, { ...details, mapUrl: 'http://insecure.example.com' })).status).toBe(
      400
    );
    expect((await put(roomId, { ...details, costPerPlayerCents: -5 })).status).toBe(400);
    const missing = await put('m'.repeat(21), details);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { code: string }).code).toBe('ROOM_NOT_FOUND');

    const started = await call(
      `/api/v1/rooms/${roomId}/start`,
      { method: 'POST', headers: { cookie } },
      ip
    );
    expect(started.status).toBe(201);
    const startedGame = (await started.json()) as { id: string; details: unknown };
    expect(startedGame.details).toEqual(details);
    const game = await call(`/api/v1/games/${startedGame.id}`, { headers: { cookie } }, ip);
    expect(await detailsOf(game)).toEqual(details);

    const late = await put(roomId, { ...details, placeName: 'Outro' });
    expect(late.status).toBe(409);
    expect(((await late.json()) as { code: string }).code).toBe('ROOM_ALREADY_STARTED');
    const after = await call(`/api/v1/rooms/${roomId}`, { headers: { cookie } }, ip);
    expect(await detailsOf(after)).toEqual(details);
  });

  it('gives a room without details all-null details and starts it as before', async () => {
    const { cookie, ip } = await openSession();
    const created = await call('/api/v1/rooms', { method: 'POST', headers: { cookie } }, ip);
    const { roomId } = (await created.json()) as { roomId: string };
    const started = await call(
      `/api/v1/rooms/${roomId}/start`,
      { method: 'POST', headers: { cookie } },
      ip
    );
    expect(started.status).toBe(201);
    expect(((await started.json()) as { details: unknown }).details).toEqual({
      date: null,
      time: null,
      placeName: null,
      mapUrl: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    });
  });

  it('returns the documented error shapes', async () => {
    const { cookie, ip } = await openSession();
    const unknownId = 'u'.repeat(21);
    const shape = { code: expect.any(String), message: expect.any(String) };
    const missing = await call(`/api/v1/rooms/${unknownId}`, { headers: { cookie } }, ip);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual(shape);
    const badId = await call('/api/v1/rooms/short', { headers: { cookie } }, ip);
    expect(badId.status).toBe(400);
    const anonymous = await call(`/api/v1/rooms/${unknownId}`);
    expect(anonymous.status).toBe(401);
    expect(await anonymous.json()).toEqual(shape);
  });

  it('accepts the API key header as an alternative to the session cookie', async () => {
    const res = await call('/api/v1/rooms', { method: 'POST', headers: { 'x-api-key': API_KEY } });
    expect(res.status).toBe(201);
  });

  it('rate limits POST /api/v1/session with the RL_SESSION binding', async () => {
    const ip = nextIp();
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await call('/api/v1/session', { method: 'POST' }, ip)).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
    expect(statuses).toContain(429);
    const other = await call('/api/v1/session', { method: 'POST' }, nextIp());
    expect(other.status).toBe(204);
  });

  it('does not rate limit /health', async () => {
    const ip = nextIp();
    for (let i = 0; i < 40; i++) expect((await call('/health', {}, ip)).status).toBe(200);
  });
});

describe('session cookie compatibility', () => {
  it('issues cookies that verify with the Web Crypto helpers', async () => {
    const { cookie } = await openSession();
    const value = decodeURIComponent(cookie.slice('fm_session='.length));
    expect(await verifySessionCookie(value, SECRET)).toEqual({ id: expect.any(String) });
    expect(await verifySessionCookie(value, 'x'.repeat(32))).toBeNull();
  });

  it('signs with HMAC-SHA256 and base64url', async () => {
    const signature = await sign('abc.123', 'k'.repeat(32));
    expect(signature).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await sign('abc.123', 'k'.repeat(32))).toBe(signature);
    expect(await sign('abc.124', 'k'.repeat(32))).not.toBe(signature);
  });

  it('accepts a cookie signed with the same secret and rejects an expired one', async () => {
    const path = `/api/v1/rooms/${'a'.repeat(21)}`;
    const fresh = await createSessionCookieValue(SECRET, 60);
    const ok = await call(path, { headers: { cookie: `fm_session=${fresh}` } });
    expect(ok.status).toBe(404);
    const expired = await createSessionCookieValue(SECRET, 60, Date.now() - 120_000);
    const denied = await call(path, { headers: { cookie: `fm_session=${expired}` } });
    expect(denied.status).toBe(401);
  });
});

describe('D1 integrity under concurrency', () => {
  it('keeps positions unique and contiguous when players are added at the same time', async () => {
    const repo = new RoomRepository(env.DB);
    const room = await repo.create();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) => repo.addPlayer(room.id, `P${i}`))
    );
    expect(results.every((r) => r.ok)).toBe(true);
    const read = await repo.findById(room.id);
    expect(read!.players).toHaveLength(8);
    expect(await positionsOf(room.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('keeps positions contiguous after concurrent removes and a reorder', async () => {
    const repo = new RoomRepository(env.DB);
    const room = await repo.create();
    const added = await Promise.all(
      Array.from({ length: 6 }, (_, i) => repo.addPlayer(room.id, `P${i}`))
    );
    const ids = added.map((r) => (r.ok ? r.data.id : ''));
    await Promise.all([repo.removePlayer(room.id, ids[1]!), repo.removePlayer(room.id, ids[4]!)]);
    await repo.reorder(room.id, 0, 3);
    const read = await repo.findById(room.id);
    expect(read!.players).toHaveLength(4);
    expect(await positionsOf(room.id)).toEqual([0, 1, 2, 3]);
  });

  it('removes players with their room (ON DELETE CASCADE)', async () => {
    const repo = new RoomRepository(env.DB);
    const room = await repo.create();
    await repo.addPlayer(room.id, 'Ana');
    await env.DB.prepare('DELETE FROM rooms WHERE id = ?').bind(room.id).run();
    const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM room_players').first<{
      n: number;
    }>();
    expect(left!.n).toBe(0);
  });

  it('enforces the schema CHECK constraints', async () => {
    const repo = new RoomRepository(env.DB);
    const room = await repo.create();
    await expect(
      env.DB.prepare(
        "INSERT INTO room_players (id, room_id, name, priority, position) VALUES ('x', ?, 'A', 2, 0)"
      )
        .bind(room.id)
        .run()
    ).rejects.toThrow();
  });
});
