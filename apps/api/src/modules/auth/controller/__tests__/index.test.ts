import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createErrorHandler } from '@core/error/index.js';
import {
  createAuthCookieValue,
  createOauthCookieValue,
  randomToken,
} from '@core/security/authCookie.js';
import { authRoutes } from '@modules/auth/route/index.js';
import { AUTH_FLAG, AuthService } from '@modules/auth/service/index.js';
import { AuthController } from '../index.js';

const SECRET = 'test-secret-with-at-least-32-characters';
const NOW = Date.parse('2026-12-07T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;

const build = (secure = true) => {
  const repo = {
    createSession: vi.fn(async () => undefined),
    findSession: vi.fn(async (): Promise<unknown> => null),
    refreshSession: vi.fn(async () => undefined),
    deleteSession: vi.fn(async () => undefined),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({ [AUTH_FLAG]: true })),
  };
  const provider = {
    id: 'test-idp',
    createAuthorizationUrl: vi.fn(() => new URL('https://idp.test/authorize?x=1')),
    fetchProfile: vi.fn(async () => ({ subject: 'sub-1', name: 'Ana' })),
  };
  const service = new AuthService(repo as never, flags as never, provider, () => NOW);
  const controller = new AuthController(service, { sessionSecret: SECRET, secure });
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
  app.route('/auth', authRoutes(controller));
  return { app, repo, flags, provider };
};

const setCookies = (res: Response): string[] => res.headers.getSetCookie();

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('flag off', () => {
  it.each([
    ['GET', '/auth/start'],
    ['GET', '/auth/callback?code=c&state=s'],
    ['GET', '/auth/me'],
    ['POST', '/auth/logout'],
  ])('%s %s is a 404', async (method, path) => {
    ctx.flags.getFlags.mockResolvedValue({ [AUTH_FLAG]: false });
    const res = await ctx.app.request(path, { method });
    expect(res.status).toBe(404);
    expect(setCookies(res)).toEqual([]);
  });
});

describe('one flag read per request', () => {
  it('reads the flags once for start and once for callback', async () => {
    await ctx.app.request('/auth/start');
    expect(ctx.flags.getFlags).toHaveBeenCalledTimes(1);
    ctx.flags.getFlags.mockClear();
    await ctx.app.request('/auth/callback?error=access_denied');
    expect(ctx.flags.getFlags).toHaveBeenCalledTimes(1);
  });

  it('answers 404 when a handler runs without the flag check having set the provider', async () => {
    const controller = new AuthController({} as never, { sessionSecret: SECRET, secure: true });
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
    app.get('/start', (c) => controller.start(c));
    expect((await app.request('/start')).status).toBe(404);
  });
});

describe('GET /start', () => {
  it('redirects to the provider and sets the signed handshake cookie', async () => {
    const res = await ctx.app.request('/auth/start');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://idp.test/authorize?x=1');
    const [cookie] = setCookies(res);
    expect(cookie).toMatch(/^fm_oauth=[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=600');
  });

  it('omits Secure on plain http development', async () => {
    const { app } = build(false);
    const res = await app.request('/auth/start');
    expect(setCookies(res)[0]).not.toContain('Secure');
  });
});

describe('GET /callback', () => {
  const handshake = async () => {
    const state = randomToken();
    const verifier = randomToken();
    return {
      state,
      verifier,
      cookie: `fm_oauth=${await createOauthCookieValue(state, verifier, SECRET)}`,
    };
  };

  it('opens a session, sets fm_auth, clears the handshake and goes home', async () => {
    const { state, verifier, cookie } = await handshake();
    const res = await ctx.app.request(`/auth/callback?code=abc&state=${state}`, {
      headers: { cookie },
    });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
    expect(ctx.provider.fetchProfile).toHaveBeenCalledWith('abc', verifier);
    expect(ctx.repo.createSession).toHaveBeenCalledOnce();
    const cookies = setCookies(res);
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toMatch(/^fm_oauth=;.*Max-Age=0/);
    expect(cookies[1]).toMatch(/^fm_auth=[A-Za-z0-9_-]{43}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43};/);
    expect(cookies[1]).toContain('HttpOnly');
    expect(cookies[1]).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
  });

  it('rejects a state that does not match the handshake cookie', async () => {
    const { cookie } = await handshake();
    const res = await ctx.app.request('/auth/callback?code=abc&state=other', {
      headers: { cookie },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'INVALID_LOGIN_STATE' });
    expect(ctx.repo.createSession).not.toHaveBeenCalled();
  });

  it('rejects a missing, forged or unsigned handshake cookie', async () => {
    const { state } = await handshake();
    const none = await ctx.app.request(`/auth/callback?code=abc&state=${state}`);
    expect(none.status).toBe(400);
    const forged = await ctx.app.request(`/auth/callback?code=abc&state=${state}`, {
      headers: { cookie: `fm_oauth=${state}.${state}.${state}` },
    });
    expect(forged.status).toBe(400);
  });

  it('rejects a callback without code or state', async () => {
    const { cookie } = await handshake();
    const res = await ctx.app.request('/auth/callback', { headers: { cookie } });
    expect(res.status).toBe(400);
  });

  it('goes home without a session when the user denied access', async () => {
    const res = await ctx.app.request('/auth/callback?error=access_denied');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
    expect(ctx.repo.createSession).not.toHaveBeenCalled();
    expect(setCookies(res)[0]).toMatch(/^fm_oauth=;/);
  });

  it('answers 400 on an oversized code', async () => {
    const res = await ctx.app.request(`/auth/callback?code=${'a'.repeat(3000)}&state=s`);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('returns 502 when the provider fails', async () => {
    const { AppError } = await import('@core/error/index.js');
    ctx.provider.fetchProfile.mockRejectedValue(new AppError('AUTH_PROVIDER_FAILED', 'x', 502));
    const { state, cookie } = await handshake();
    const res = await ctx.app.request(`/auth/callback?code=abc&state=${state}`, {
      headers: { cookie },
    });
    expect(res.status).toBe(502);
  });
});

describe('GET /me', () => {
  const signedIn = async (name = 'Ana') => {
    const token = randomToken();
    return { token, cookie: `fm_auth=${await createAuthCookieValue(token, name, SECRET)}` };
  };
  const row = (refreshedAgo: number) => ({
    userId: 'user-1',
    refreshedAt: new Date(NOW - refreshedAgo).toISOString(),
    expiresAt: new Date(NOW + DAY * 20).toISOString(),
  });

  it('is { user: null } for an anonymous visitor, with no cookie change', async () => {
    const res = await ctx.app.request('/auth/me');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: null });
    expect(setCookies(res)).toEqual([]);
  });

  it('returns the id and the name carried in the cookie', async () => {
    ctx.repo.findSession.mockResolvedValue(row(1000));
    const { cookie } = await signedIn('José');
    const res = await ctx.app.request('/auth/me', { headers: { cookie } });
    expect(await res.json()).toEqual({ user: { id: 'user-1', name: 'José' } });
    expect(setCookies(res)).toEqual([]);
  });

  it('re-sends the cookie when the session slid forward', async () => {
    ctx.repo.findSession.mockResolvedValue(row(DAY));
    const { cookie } = await signedIn();
    const res = await ctx.app.request('/auth/me', { headers: { cookie } });
    expect(setCookies(res)[0]).toContain(cookie);
    expect(setCookies(res)[0]).toContain('Max-Age=2592000');
  });

  it('clears a forged cookie and answers anonymous', async () => {
    const res = await ctx.app.request('/auth/me', { headers: { cookie: 'fm_auth=a.b.c' } });
    expect(await res.json()).toEqual({ user: null });
    expect(setCookies(res)[0]).toMatch(/^fm_auth=;.*Max-Age=0/);
  });

  it('clears the cookie when the session is gone from the database', async () => {
    const { cookie } = await signedIn();
    const res = await ctx.app.request('/auth/me', { headers: { cookie } });
    expect(await res.json()).toEqual({ user: null });
    expect(setCookies(res)[0]).toMatch(/^fm_auth=;.*Max-Age=0/);
  });
});

describe('POST /logout', () => {
  it('deletes the session and clears the cookie', async () => {
    const token = randomToken();
    const cookie = `fm_auth=${await createAuthCookieValue(token, 'Ana', SECRET)}`;
    const res = await ctx.app.request('/auth/logout', { method: 'POST', headers: { cookie } });
    expect(res.status).toBe(204);
    expect(ctx.repo.deleteSession).toHaveBeenCalledOnce();
    expect(setCookies(res)[0]).toMatch(/^fm_auth=;.*Max-Age=0/);
  });

  it('still answers 204 for an anonymous or forged cookie, without touching the database', async () => {
    const res = await ctx.app.request('/auth/logout', {
      method: 'POST',
      headers: { cookie: 'fm_auth=a.b.c' },
    });
    expect(res.status).toBe(204);
    expect(ctx.repo.deleteSession).not.toHaveBeenCalled();
  });
});
