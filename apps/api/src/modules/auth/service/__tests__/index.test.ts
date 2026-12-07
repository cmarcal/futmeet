import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_FLAG, AuthService, SESSION_TTL_SECONDS } from '../index.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-07T12:00:00.000Z');

const build = (options: { flag?: boolean; google?: boolean } = {}) => {
  const repo = {
    createSession: vi.fn(async () => undefined),
    findSession: vi.fn(async (): Promise<unknown> => null),
    refreshSession: vi.fn(async () => undefined),
    deleteSession: vi.fn(async () => undefined),
  };
  const flags = { getFlags: vi.fn(async () => ({ [AUTH_FLAG]: options.flag ?? true })) };
  const google = {
    createAuthorizationUrl: vi.fn(() => new URL('https://accounts.google.com/o/oauth2/v2/auth')),
    fetchProfile: vi.fn(async () => ({ sub: 'sub-1', name: 'Ana' })),
  };
  const service = new AuthService(
    repo as never,
    flags as never,
    options.google === false ? undefined : google,
    () => NOW
  );
  return { service, repo, flags, google };
};

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('requireEnabled', () => {
  it('passes when the flag is on and Google is configured', async () => {
    await expect(ctx.service.requireEnabled()).resolves.toBe(ctx.google);
  });

  it('is a 404 when the flag is off', async () => {
    const { service } = build({ flag: false });
    await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
  });

  it('is a 404 when Google is not configured, without reading flags', async () => {
    const { service, flags } = build({ google: false });
    await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
    expect(flags.getFlags).not.toHaveBeenCalled();
  });

  it('is a 404 when the flag has no row', async () => {
    ctx.flags.getFlags.mockResolvedValue({} as never);
    await expect(ctx.service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('startLogin', () => {
  it('returns Google URL with a fresh state and verifier', async () => {
    const result = await ctx.service.startLogin();
    expect(result.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.state).not.toBe(result.verifier);
    expect(ctx.google.createAuthorizationUrl).toHaveBeenCalledWith(result.state, result.verifier);
  });
});

describe('completeLogin', () => {
  it('opens a session that stores only the sub and a token hash', async () => {
    const result = await ctx.service.completeLogin('code', 's', 's', 'verifier');
    expect(result.name).toBe('Ana');
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ctx.google.fetchProfile).toHaveBeenCalledWith('code', 'verifier');
    const call = ctx.repo.createSession.mock.calls[0] as unknown as [Record<string, string>];
    const saved = call[0];
    expect(saved.googleSub).toBe('sub-1');
    expect(saved.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.tokenHash).not.toContain(result.token);
    expect(saved.userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.now).toBe('2026-12-07T12:00:00.000Z');
    expect(Date.parse(saved.expiresAt) - NOW).toBe(SESSION_TTL_SECONDS * 1000);
    expect(JSON.stringify(saved)).not.toContain('Ana');
  });

  it('rejects a state that differs from the cookie, before calling Google', async () => {
    await expect(ctx.service.completeLogin('code', 'a', 'b', 'v')).rejects.toMatchObject({
      code: 'INVALID_LOGIN_STATE',
    });
    expect(ctx.google.fetchProfile).not.toHaveBeenCalled();
    expect(ctx.repo.createSession).not.toHaveBeenCalled();
  });

  it('is a 404 when the flag is off', async () => {
    const { service } = build({ flag: false });
    await expect(service.completeLogin('c', 's', 's', 'v')).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('does not open a session when Google fails', async () => {
    ctx.google.fetchProfile.mockRejectedValue(new Error('boom'));
    await expect(ctx.service.completeLogin('c', 's', 's', 'v')).rejects.toThrow('boom');
    expect(ctx.repo.createSession).not.toHaveBeenCalled();
  });
});

describe('getSession', () => {
  const stored = (refreshedAgoMs: number, expiresInMs: number) => ({
    userId: 'user-1',
    refreshedAt: new Date(NOW - refreshedAgoMs).toISOString(),
    expiresAt: new Date(NOW + expiresInMs).toISOString(),
  });

  it('is null for an unknown token', async () => {
    expect(await ctx.service.getSession('token')).toBeNull();
  });

  it('is null once expired, even if the row is still there', async () => {
    ctx.repo.findSession.mockResolvedValue(stored(DAY * 40, -1));
    expect(await ctx.service.getSession('token')).toBeNull();
    expect(ctx.repo.refreshSession).not.toHaveBeenCalled();
  });

  it('returns the user without writing when refreshed within a day', async () => {
    ctx.repo.findSession.mockResolvedValue(stored(DAY - 1000, DAY * 29));
    expect(await ctx.service.getSession('token')).toEqual({ userId: 'user-1', refreshed: false });
    expect(ctx.repo.refreshSession).not.toHaveBeenCalled();
  });

  it('slides the expiry forward after a day', async () => {
    ctx.repo.findSession.mockResolvedValue(stored(DAY, DAY * 29));
    expect(await ctx.service.getSession('token')).toEqual({ userId: 'user-1', refreshed: true });
    const call = ctx.repo.refreshSession.mock.calls[0] as unknown as [string, string, string];
    expect(call[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(Date.parse(call[1]) - NOW).toBe(SESSION_TTL_SECONDS * 1000);
    expect(call[2]).toBe('2026-12-07T12:00:00.000Z');
  });
});

describe('logout', () => {
  it('deletes the session by token hash', async () => {
    await ctx.service.logout('token');
    const call = ctx.repo.deleteSession.mock.calls[0] as unknown as [string];
    expect(call[0]).toMatch(/^[0-9a-f]{64}$/);
  });
});
