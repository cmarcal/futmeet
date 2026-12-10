import { describe, expect, it, vi } from 'vitest';
import type { AppContext } from '@core/http/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import { LeagueShareController } from '../share.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const LEAGUE = 'a'.repeat(21);

const service = () => ({
  requireEnabled: vi.fn(async () => undefined),
  get: vi.fn(async () => ({ token: 'tok' })),
  enable: vi.fn(async () => ({ token: 'tok' })),
  disable: vi.fn(async () => undefined),
  readShared: vi.fn(async () => ({ league: { name: 'Racha' } })),
});

const context = (userId: string | undefined, params: Record<string, string> = {}) => {
  const json = vi.fn((body: unknown) => new Response(JSON.stringify(body)));
  const body = vi.fn((_b: null, status: number) => new Response(null, { status }));
  const c = {
    get: (key: string) => (key === 'userId' ? userId : undefined),
    req: { param: (name: string) => params[name] },
    json,
    body,
  };
  return { c: c as unknown as AppContext, json, body };
};

describe('requireEnabled', () => {
  it('lets the request through when the service agrees and stops it when not', async () => {
    const svc = service();
    const next = vi.fn(async () => undefined);
    await new LeagueShareController(svc as never).requireEnabled({} as AppContext, next);
    expect(next).toHaveBeenCalledOnce();
    svc.requireEnabled.mockRejectedValue(new Error('flag off'));
    const blocked = vi.fn(async () => undefined);
    await expect(
      new LeagueShareController(svc as never).requireEnabled({} as AppContext, blocked)
    ).rejects.toThrow('flag off');
    expect(blocked).not.toHaveBeenCalled();
  });
});

describe('owner routes', () => {
  it('get and enable pass the signed-in user and the league and answer with the link state', async () => {
    const svc = service();
    const controller = new LeagueShareController(svc as never);
    const { c, json } = context(OWNER, { leagueId: LEAGUE });
    await controller.get(c);
    await controller.enable(c);
    expect(svc.get).toHaveBeenCalledWith(OWNER, LEAGUE);
    expect(svc.enable).toHaveBeenCalledWith(OWNER, LEAGUE);
    expect(json).toHaveBeenCalledWith({ token: 'tok' });
  });

  it('disable answers 204', async () => {
    const svc = service();
    const { c, body } = context(OWNER, { leagueId: LEAGUE });
    await new LeagueShareController(svc as never).disable(c);
    expect(svc.disable).toHaveBeenCalledWith(OWNER, LEAGUE);
    expect(body).toHaveBeenCalledWith(null, 204);
  });

  it.each(['get', 'enable', 'disable'] as const)('%s needs a signed-in user', async (method) => {
    const svc = service();
    const { c } = context(undefined, { leagueId: LEAGUE });
    await expect(new LeagueShareController(svc as never)[method](c)).rejects.toBeInstanceOf(
      LeagueSignInRequired
    );
    expect(svc[method]).not.toHaveBeenCalled();
  });
});

describe('readShared', () => {
  it('reads by token without any user', async () => {
    const svc = service();
    const { c, json } = context(undefined, { token: 'tok' });
    await new LeagueShareController(svc as never).readShared(c);
    expect(svc.readShared).toHaveBeenCalledWith('tok');
    expect(json).toHaveBeenCalledWith({ league: { name: 'Racha' } });
  });
});
