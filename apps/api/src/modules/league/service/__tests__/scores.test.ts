import { describe, expect, it, vi } from 'vitest';
import { LEAGUE_SCORES_FLAG, LeagueScoreService } from '../scores.js';

const round = {
  id: 'r1',
  number: 1,
  roomId: 'room',
  createdAt: 'now',
  playerIds: ['p1'],
  scores: [],
  bestOfWeek: null,
};
const scores = [{ playerId: 'p1', valueTenths: 70, goals: null, assists: null }];

const build = () => {
  const repo = {
    write: vi.fn(async (): Promise<unknown> => ({ ok: true, data: round })),
    history: vi.fn(async (): Promise<unknown> => ({ rounds: [round], averages: [] })),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({ [LEAGUE_SCORES_FLAG]: true })),
  };
  return { service: new LeagueScoreService(repo as never, flags as never), repo, flags };
};

describe('requireEnabled', () => {
  it('passes when the flag is on', async () => {
    await expect(build().service.requireEnabled()).resolves.toBeUndefined();
  });

  it.each<Record<string, boolean>>([{}, { [LEAGUE_SCORES_FLAG]: false }])(
    'is a 404 for flags %o',
    async (value) => {
      const { service, flags } = build();
      flags.getFlags.mockResolvedValue(value);
      await expect(service.requireEnabled()).rejects.toMatchObject({ statusCode: 404 });
    }
  );
});

describe('writeScores', () => {
  it('returns the round the repository reports', async () => {
    const { service, repo } = build();
    await expect(service.writeScores('u', 'l', 'r1', scores)).resolves.toBe(round);
    expect(repo.write).toHaveBeenCalledWith('u', 'l', 'r1', scores);
  });

  it.each([
    ['league_not_found', 404, 'LEAGUE_NOT_FOUND'],
    ['round_not_found', 404, 'LEAGUE_ROUND_NOT_FOUND'],
    ['round_locked', 409, 'ROUND_LOCKED'],
    ['player_not_eligible', 400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE'],
  ])('maps %s to %i %s', async (reason, status, code) => {
    const { service, repo } = build();
    repo.write.mockResolvedValue({ ok: false, reason });
    await expect(service.writeScores('u', 'l', 'r1', scores)).rejects.toMatchObject({
      statusCode: status,
      code,
    });
  });
});

describe('history', () => {
  it('returns the history', async () => {
    const { service, repo } = build();
    await expect(service.history('u', 'l')).resolves.toEqual({ rounds: [round], averages: [] });
    expect(repo.history).toHaveBeenCalledWith('u', 'l');
  });

  it('is a 404 for a league that is not the owner', async () => {
    const { service, repo } = build();
    repo.history.mockResolvedValue(null);
    await expect(service.history('u', 'l')).rejects.toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });
});
