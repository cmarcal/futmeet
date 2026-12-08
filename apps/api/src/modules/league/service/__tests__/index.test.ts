import { describe, expect, it, vi } from 'vitest';
import { LEAGUE_FLAG, LeagueService } from '../index.js';

const noDetails = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const detail = { id: 'l', name: 'Racha', createdAt: 'now', details: noDetails, players: [] };

const build = (flag = true) => {
  const repo = {
    create: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    listByOwner: vi.fn(async () => [
      { id: 'l', name: 'Racha', placeName: null, createdAt: 'now', playerCount: 0 },
    ]),
    findOwned: vi.fn(async (): Promise<unknown> => detail),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({ [LEAGUE_FLAG]: flag })),
  };
  return { service: new LeagueService(repo as never, flags as never), repo, flags };
};

describe('requireEnabled', () => {
  it('passes when the flag is on', async () => {
    await expect(build(true).service.requireEnabled()).resolves.toBeUndefined();
  });

  it('is a 404 when the flag is off or absent', async () => {
    await expect(build(false).service.requireEnabled()).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
    });
    const { service, flags } = build();
    flags.getFlags.mockResolvedValue({});
    await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('create', () => {
  it('returns the league the repository wrote', async () => {
    const { service, repo } = build();
    await expect(service.create('u', 'Racha', ['Ana'], noDetails)).resolves.toBe(detail);
    expect(repo.create).toHaveBeenCalledWith('u', 'Racha', ['Ana'], noDetails);
  });

  it('is a 409 when a player name is taken', async () => {
    const { service, repo } = build();
    repo.create.mockResolvedValue({ ok: false, reason: 'player_name_taken' });
    await expect(service.create('u', 'Racha', ['Ana', 'ana'], noDetails)).rejects.toMatchObject({
      statusCode: 409,
      code: 'LEAGUE_PLAYER_NAME_TAKEN',
    });
  });
});

describe('list', () => {
  it('asks for the caller leagues', async () => {
    const { service, repo } = build();
    expect(await service.list('u')).toHaveLength(1);
    expect(repo.listByOwner).toHaveBeenCalledWith('u');
  });
});

describe('get', () => {
  it('returns the league for its owner', async () => {
    const { service, repo } = build();
    await expect(service.get('u', 'l')).resolves.toBe(detail);
    expect(repo.findOwned).toHaveBeenCalledWith('l', 'u');
  });

  it('is a 404 when the repository finds nothing for that owner', async () => {
    const { service, repo } = build();
    repo.findOwned.mockResolvedValue(null);
    await expect(service.get('u', 'l')).rejects.toMatchObject({
      statusCode: 404,
      code: 'LEAGUE_NOT_FOUND',
    });
  });
});
