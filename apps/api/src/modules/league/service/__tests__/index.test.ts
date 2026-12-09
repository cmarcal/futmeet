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
    update: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    addPlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    updatePlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    delete: vi.fn(async (): Promise<unknown> => ({ ok: true, data: undefined })),
    removePlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: undefined })),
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

describe('write methods', () => {
  it('update returns the league and passes the patch on', async () => {
    const { service, repo } = build();
    await expect(service.update('u', 'l', { name: 'Novo' })).resolves.toBe(detail);
    expect(repo.update).toHaveBeenCalledWith('u', 'l', { name: 'Novo' });
  });

  it('addPlayer returns the league', async () => {
    const { service, repo } = build();
    await expect(service.addPlayer('u', 'l', 'Ana', 'rotating', 'defender')).resolves.toBe(detail);
    expect(repo.addPlayer).toHaveBeenCalledWith('u', 'l', 'Ana', 'rotating', 'defender');
  });

  it('updatePlayer returns the league', async () => {
    const { service, repo } = build();
    await expect(service.updatePlayer('u', 'l', 'p', { position: 1 })).resolves.toBe(detail);
    expect(repo.updatePlayer).toHaveBeenCalledWith('u', 'l', 'p', { position: 1 });
  });

  it('delete resolves with nothing and is a 404 when the league is not found', async () => {
    const { service, repo } = build();
    await expect(service.delete('u', 'l')).resolves.toBeUndefined();
    expect(repo.delete).toHaveBeenCalledWith('u', 'l');
    repo.delete.mockResolvedValue({ ok: false, reason: 'league_not_found' });
    await expect(service.delete('u', 'l')).rejects.toMatchObject({ statusCode: 404 });
  });

  it('removePlayer resolves with nothing', async () => {
    const { service, repo } = build();
    await expect(service.removePlayer('u', 'l', 'p')).resolves.toBeUndefined();
    expect(repo.removePlayer).toHaveBeenCalledWith('u', 'l', 'p');
  });

  it.each([
    ['league_not_found', 404, 'LEAGUE_NOT_FOUND'],
    ['player_not_found', 404, 'LEAGUE_PLAYER_NOT_FOUND'],
    ['player_name_taken', 409, 'LEAGUE_PLAYER_NAME_TAKEN'],
    ['league_full', 409, 'LEAGUE_FULL'],
    ['invalid_position', 400, 'INVALID_LEAGUE_PLAYER_POSITION'],
  ])('maps the rejection %s to %i %s on every write', async (reason, status, code) => {
    const { service, repo } = build();
    const rejected = { ok: false, reason };
    repo.update.mockResolvedValue(rejected);
    repo.addPlayer.mockResolvedValue(rejected);
    repo.updatePlayer.mockResolvedValue(rejected);
    repo.removePlayer.mockResolvedValue(rejected);
    const expected = { statusCode: status, code };
    await expect(service.update('u', 'l', { name: 'N' })).rejects.toMatchObject(expected);
    await expect(service.addPlayer('u', 'l', 'A', 'regular', null)).rejects.toMatchObject(expected);
    await expect(service.updatePlayer('u', 'l', 'p', { role: null })).rejects.toMatchObject(
      expected
    );
    await expect(service.removePlayer('u', 'l', 'p')).rejects.toMatchObject(expected);
  });
});
