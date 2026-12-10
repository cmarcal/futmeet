import { describe, expect, it } from 'vitest';
import { LeagueShareQuery } from '../share.js';

const build = () => {
  const calls: { sql: string; binds: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...binds: unknown[]) => {
        calls.push({ sql, binds });
        return { sql, binds };
      },
    }),
  };
  return { q: new LeagueShareQuery(db as never), calls };
};

describe('owner statements', () => {
  it('always bind the owner, so a league that is not yours matches nothing', () => {
    const { q, calls } = build();
    q.selectToken('l', 'o');
    q.enable('l', 'o', 'tok');
    q.disable('l', 'o');
    q.selectOwned('l', 'o');
    calls.forEach((call) => expect(call.sql).toContain('owner_user_id = ?'));
    expect(calls.map((call) => call.binds)).toEqual([
      ['l', 'o'],
      ['tok', 'l', 'o'],
      ['l', 'o'],
      ['l', 'o'],
    ]);
  });

  it('keeps an existing token on enable and clears it on disable', () => {
    const { q, calls } = build();
    q.enable('l', 'o', 'tok');
    q.disable('l', 'o');
    expect(calls[0]!.sql).toContain('COALESCE(share_token, ?)');
    expect(calls[1]!.sql).toContain('SET share_token = NULL');
  });
});

describe('public statements', () => {
  it('are all keyed by the share token alone and read only', () => {
    const { q, calls } = build();
    q.selectSharedLeague('t');
    q.selectSharedRoundCount('t');
    q.selectSharedAverages('t');
    q.selectSharedStats('t');
    q.selectSharedBest('t');
    calls.forEach((call) => {
      expect(call.sql).toContain('share_token = ?');
      expect(call.sql).not.toMatch(/\b(INSERT|UPDATE|DELETE)\b/);
      expect(call.binds).toEqual(['t']);
    });
  });

  it('never select ids or owner data', () => {
    const { q, calls } = build();
    q.selectSharedLeague('t');
    q.selectSharedAverages('t');
    q.selectSharedStats('t');
    q.selectSharedBest('t');
    calls.forEach((call) => {
      expect(call.sql).not.toMatch(/owner_user_id|room_id|AS player_id/);
    });
  });
});
