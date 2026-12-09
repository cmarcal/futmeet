import { describe, expect, it } from 'vitest';
import { LeagueRoundQuery, rowToRound } from '../rounds.js';

describe('rowToRound', () => {
  it('maps the columns to the API shape', () => {
    expect(
      rowToRound({ id: 'r', round_number: 3, room_id: 'room', created_at: '2026-12-08T10:00:00Z' })
    ).toEqual({ id: 'r', number: 3, roomId: 'room', createdAt: '2026-12-08T10:00:00Z' });
  });
});

describe('LeagueRoundQuery.selectRoster', () => {
  const build = (ids: string[]) => {
    const calls: { sql: string; binds: unknown[] }[] = [];
    const db = {
      prepare: (sql: string) => ({
        bind: (...binds: unknown[]) => {
          calls.push({ sql, binds });
          return {};
        },
      }),
    };
    new LeagueRoundQuery(db as never).selectRoster('league', 'owner', ids);
    return calls[0]!;
  };

  it('asks only for regular players when no rotating player is chosen', () => {
    const { sql, binds } = build([]);
    expect(sql).not.toContain('rotating');
    expect(binds).toEqual(['league', 'owner']);
  });

  it('binds one mark per chosen rotating player', () => {
    const { sql, binds } = build(['a', 'b']);
    expect(sql).toContain("p.kind = 'rotating' AND p.id IN (?, ?)");
    expect(binds).toEqual(['league', 'owner', 'a', 'b']);
  });
});

describe('LeagueRoundQuery.selectLeagueOfRoom', () => {
  it('joins the round to a league of the owner and binds the room and owner', () => {
    const calls: { sql: string; binds: unknown[] }[] = [];
    const db = {
      prepare: (sql: string) => ({
        bind: (...binds: unknown[]) => {
          calls.push({ sql, binds });
          return {};
        },
      }),
    };
    new LeagueRoundQuery(db as never).selectLeagueOfRoom('room', 'owner');
    expect(calls[0]!.sql).toContain('league_rounds');
    expect(calls[0]!.sql).toContain('owner_user_id = ?');
    expect(calls[0]!.binds).toEqual(['room', 'owner']);
  });
});
