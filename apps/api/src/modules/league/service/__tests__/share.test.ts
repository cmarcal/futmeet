import { describe, expect, it, vi } from 'vitest';
import { LEAGUE_FLAG } from '../index.js';
import { LEAGUE_SCORES_FLAG } from '../scores.js';
import { LeagueShareService, generateShareToken } from '../share.js';

const stats = {
  league: { name: 'Racha' },
  roundsHeld: 1,
  averages: [],
  stats: [],
  bestOfWeek: null,
};

const build = (
  flags: Record<string, boolean> = { [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: true }
) => {
  const repo = {
    get: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: null } })),
    enable: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: 'tok' } })),
    disable: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: null } })),
    readShared: vi.fn(async (): Promise<unknown> => stats),
  };
  const flagService = { getFlags: vi.fn(async () => flags) };
  const service = new LeagueShareService(repo as never, flagService as never, () => 'fresh-token');
  return { service, repo, flagService };
};

describe('requireEnabled', () => {
  it('passes when league and league-scores are on', async () => {
    await expect(build().service.requireEnabled()).resolves.toBeUndefined();
  });

  it.each([
    ['both off', {}],
    ['league off', { [LEAGUE_FLAG]: false, [LEAGUE_SCORES_FLAG]: true }],
    ['league-scores off', { [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: false }],
    ['league-scores missing', { [LEAGUE_FLAG]: true }],
  ])('is a 404 when %s', async (_name, flags) => {
    await expect(build(flags).service.requireEnabled()).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });
});

describe('owner calls', () => {
  it('reads the link state', async () => {
    const { service, repo } = build();
    await expect(service.get('u', 'l')).resolves.toEqual({ token: null });
    expect(repo.get).toHaveBeenCalledWith('u', 'l');
  });

  it('turns sharing on with a freshly generated token', async () => {
    const { service, repo } = build();
    await expect(service.enable('u', 'l')).resolves.toEqual({ token: 'tok' });
    expect(repo.enable).toHaveBeenCalledWith('u', 'l', 'fresh-token');
  });

  it('turns sharing off', async () => {
    const { service, repo } = build();
    await expect(service.disable('u', 'l')).resolves.toBeUndefined();
    expect(repo.disable).toHaveBeenCalledWith('u', 'l');
  });

  it.each(['get', 'enable', 'disable'] as const)(
    '%s is a 404 for a league that is not the owner’s',
    async (method) => {
      const { service, repo } = build();
      repo[method].mockResolvedValue({ ok: false, reason: 'league_not_found' });
      await expect(service[method]('u', 'l')).rejects.toMatchObject({
        statusCode: 404,
        code: 'LEAGUE_NOT_FOUND',
      });
    }
  );
});

describe('readShared', () => {
  it('returns the stats for a token', async () => {
    const { service, repo } = build();
    await expect(service.readShared('tok')).resolves.toBe(stats);
    expect(repo.readShared).toHaveBeenCalledWith('tok');
  });

  it('is the generic 404 for an unknown or revoked token', async () => {
    const { service, repo } = build();
    repo.readShared.mockResolvedValue(null);
    await expect(service.readShared('nope')).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  });
});

describe('generateShareToken', () => {
  it('is 43 url-safe characters (256 bits) and different every time', () => {
    const tokens = Array.from({ length: 50 }, generateShareToken);
    tokens.forEach((token) => expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/));
    expect(new Set(tokens).size).toBe(50);
  });
});
