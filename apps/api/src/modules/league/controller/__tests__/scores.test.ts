import { describe, expect, it, vi } from 'vitest';
import type { AppContext } from '@core/http/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import { LeagueScoreController } from '../scores.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const LEAGUE = 'a'.repeat(21);
const ROUND = 'b'.repeat(21);
const scores = [{ playerId: '00000000-0000-4000-8000-000000000001', valueTenths: 75 }];
const round = {
  id: ROUND,
  number: 2,
  roomId: 'room2',
  createdAt: '2026-12-08T10:00:00.000Z',
  playerIds: [scores[0]!.playerId],
  scores,
  bestOfWeek: { playerIds: [scores[0]!.playerId], valueTenths: 75 },
};
const history = { rounds: [round], averages: [] };

const service = () => ({
  requireEnabled: vi.fn(async () => undefined),
  writeScores: vi.fn(async () => round),
  history: vi.fn(async () => history),
});

const context = (userId: string | undefined, params: Record<string, string> = {}) => {
  const json = vi.fn((body: unknown) => new Response(JSON.stringify(body)));
  const c = {
    get: (key: string) => (key === 'userId' ? userId : undefined),
    req: { param: (name: string) => params[name], valid: () => ({ scores }) },
    json,
  };
  return { c: c as unknown as AppContext, json };
};

describe('requireEnabled', () => {
  it('asks the service and then lets the request through', async () => {
    const svc = service();
    const next = vi.fn(async () => undefined);
    await new LeagueScoreController(svc as never).requireEnabled({} as AppContext, next);
    expect(svc.requireEnabled).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
  });

  it('stops the request when the service refuses', async () => {
    const svc = service();
    svc.requireEnabled.mockRejectedValue(new Error('flag off'));
    const next = vi.fn(async () => undefined);
    await expect(
      new LeagueScoreController(svc as never).requireEnabled({} as AppContext, next)
    ).rejects.toThrow('flag off');
    expect(next).not.toHaveBeenCalled();
  });
});

describe('write', () => {
  it('passes the signed-in user, both path ids and the validated scores, and returns the round', async () => {
    const svc = service();
    const { c, json } = context(OWNER, { leagueId: LEAGUE, roundId: ROUND });
    await new LeagueScoreController(svc as never).write(c);
    expect(svc.writeScores).toHaveBeenCalledWith(OWNER, LEAGUE, ROUND, scores);
    expect(json).toHaveBeenCalledWith({ round });
  });

  it('falls back to empty ids when the path has none', async () => {
    const svc = service();
    await new LeagueScoreController(svc as never).write(context(OWNER).c);
    expect(svc.writeScores).toHaveBeenCalledWith(OWNER, '', '', scores);
  });

  it('refuses a request that reaches it without a signed-in user', async () => {
    const svc = service();
    await expect(
      new LeagueScoreController(svc as never).write(context(undefined).c)
    ).rejects.toBeInstanceOf(LeagueSignInRequired);
    expect(svc.writeScores).not.toHaveBeenCalled();
  });
});

describe('history', () => {
  it('reads the league for the signed-in user and returns the history as it is', async () => {
    const svc = service();
    const { c, json } = context(OWNER, { leagueId: LEAGUE });
    await new LeagueScoreController(svc as never).history(c);
    expect(svc.history).toHaveBeenCalledWith(OWNER, LEAGUE);
    expect(json).toHaveBeenCalledWith(history);
  });

  it('refuses a request that reaches it without a signed-in user', async () => {
    const svc = service();
    await expect(
      new LeagueScoreController(svc as never).history(context(undefined).c)
    ).rejects.toBeInstanceOf(LeagueSignInRequired);
    expect(svc.history).not.toHaveBeenCalled();
  });
});
