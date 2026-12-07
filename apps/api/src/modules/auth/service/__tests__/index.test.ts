import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AUTH_FLAG, AuthService, AUTH_SESSION_TTL_SECONDS } from '../index.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-07T12:00:00.000Z');

const build = (options: { flag?: boolean; provider?: boolean } = {}) => {
  const repo = {
    createSession: vi.fn(async () => undefined),
    findSession: vi.fn(async (): Promise<unknown> => null),
    refreshSession: vi.fn(async () => undefined),
    deleteSession: vi.fn(async () => undefined),
  };
  const flags = { getFlags: vi.fn(async () => ({ [AUTH_FLAG]: options.flag ?? true })) };
  const provider = {
    id: 'test-idp',
    createAuthorizationUrl: vi.fn(() => new URL('https://idp.test/authorize')),
    fetchProfile: vi.fn(async () => ({ subject: 'sub-1', name: 'Ana' })),
  };
  const service = new AuthService(
    repo as never,
    flags as never,
    options.provider === false ? undefined : provider,
    () => NOW
  );
  return { service, repo, flags, provider };
};

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('requireEnabled', () => {
  it('passes when the flag is on and a provider is configured', async () => {
    await expect(ctx.service.requireEnabled()).resolves.toBe(ctx.provider);
  });

  it('is a 404 when the flag is off', async () => {
    const { service } = build({ flag: false });
    await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
  });

  it('is a 404 when no provider is configured, without reading flags', async () => {
    const { service, flags } = build({ provider: false });
    await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
    expect(flags.getFlags).not.toHaveBeenCalled();
  });

  it('is a 404 when the flag has no row', async () => {
    ctx.flags.getFlags.mockResolvedValue({} as never);
    await expect(ctx.service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('startLogin', () => {
  it('returns the provider URL with a fresh state and verifier', async () => {
    const result = ctx.service.startLogin(ctx.provider);
    expect(result.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.state).not.toBe(result.verifier);
    expect(ctx.provider.createAuthorizationUrl).toHaveBeenCalledWith(result.state, result.verifier);
  });

  it('does not read the flag again: the route check already did', () => {
    ctx.service.startLogin(ctx.provider);
    expect(ctx.flags.getFlags).not.toHaveBeenCalled();
  });
});

describe('completeLogin', () => {
  it('opens a session that stores only the provider, the subject and a token hash', async () => {
    const result = await ctx.service.completeLogin(ctx.provider, 'code', 's', 's', 'verifier');
    expect(result.name).toBe('Ana');
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ctx.provider.fetchProfile).toHaveBeenCalledWith('code', 'verifier');
    const call = ctx.repo.createSession.mock.calls[0] as unknown as [Record<string, string>];
    const saved = call[0];
    expect(saved.provider).toBe('test-idp');
    expect(saved.subject).toBe('sub-1');
    expect(saved.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(saved.tokenHash).not.toContain(result.token);
    expect(saved.userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(saved.now).toBe('2026-12-07T12:00:00.000Z');
    expect(Date.parse(saved.expiresAt) - NOW).toBe(AUTH_SESSION_TTL_SECONDS * 1000);
    expect(JSON.stringify(saved)).not.toContain('Ana');
  });

  it('rejects a state that differs from the cookie, before calling the provider', async () => {
    await expect(
      ctx.service.completeLogin(ctx.provider, 'code', 'a', 'b', 'v')
    ).rejects.toMatchObject({
      code: 'INVALID_LOGIN_STATE',
    });
    expect(ctx.provider.fetchProfile).not.toHaveBeenCalled();
    expect(ctx.repo.createSession).not.toHaveBeenCalled();
  });

  it('does not read the flag again: the route check already did', async () => {
    await ctx.service.completeLogin(ctx.provider, 'c', 's', 's', 'v');
    expect(ctx.flags.getFlags).not.toHaveBeenCalled();
  });

  it('does not open a session when the provider fails', async () => {
    ctx.provider.fetchProfile.mockRejectedValue(new Error('boom'));
    await expect(ctx.service.completeLogin(ctx.provider, 'c', 's', 's', 'v')).rejects.toThrow(
      'boom'
    );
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
    expect(Date.parse(call[1]) - NOW).toBe(AUTH_SESSION_TTL_SECONDS * 1000);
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
