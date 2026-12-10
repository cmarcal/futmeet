import { describe, expect, it } from 'vitest';
import { LeagueScoreQuery } from '../scores.js';

const build = () => {
  const calls: { sql: string; binds: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => ({
      bind: (...binds: unknown[]) => {
        calls.push({ sql, binds });
        return {};
      },
    }),
  };
  return { q: new LeagueScoreQuery(db as never), calls };
};

const scores = [
  { playerId: 'a', valueTenths: 70, goals: null, assists: null },
  { playerId: 'b', valueTenths: null, goals: null, assists: null },
];
const json = JSON.stringify([
  { p: 'a', v: 70, g: null, a: null },
  { p: 'b', v: null, g: null, a: null },
]);

describe('LeagueScoreQuery', () => {
  it('binds the list as one JSON value, so the parameter count does not grow with it', () => {
    const { q, calls } = build();
    q.upsertScores('r', 'l', 'o', scores, 'now');
    q.deleteScores('r', 'l', 'o', scores);
    q.selectEligible('r', 'l', 'o', scores);
    expect(calls[0]!.binds).toEqual(['r', 'now', json, 'r', 'l', 'o', json, 2, 'r']);
    expect(calls[1]!.binds).toEqual(['r', json, 'r', 'l', 'o', json, 2, 'r']);
    expect(calls[2]!.binds).toEqual(['r', 'l', 'o', json, 2, 'r']);
  });

  it('guards the writes with the same eligibility check', () => {
    const { q, calls } = build();
    q.upsertScores('r', 'l', 'o', scores, 'now');
    q.deleteScores('r', 'l', 'o', scores);
    for (const { sql } of calls) {
      expect(sql).toContain("p.kind = 'regular'");
      expect(sql).toContain('newer.round_number > cur.round_number');
    }
    expect(calls[0]!.sql).toContain('ON CONFLICT (round_id, league_player_id)');
  });

  it('detects a closed round with a newer round of the same league', () => {
    const { q, calls } = build();
    q.selectLocked('r');
    expect(calls[0]!.sql).toContain('newer.round_number > cur.round_number');
    expect(calls[0]!.binds).toEqual(['r']);
  });

  it('rounds the average half up in integer tenths and orders by average then name', () => {
    const { q, calls } = build();
    q.selectAverages('l', 'o');
    expect(calls[0]!.sql).toContain('(2 * SUM(s.value_tenths) + COUNT(*)) / (2 * COUNT(*))');
    expect(calls[0]!.sql).toContain('ORDER BY average_tenths DESC, p.name COLLATE NOCASE');
    expect(calls[0]!.binds).toEqual(['l', 'o']);
  });

  it('counts recorded goals with COUNT of the nullable column and only for regular players of the owner', () => {
    const { q, calls } = build();
    q.selectStats('l', 'o');
    expect(calls[0]!.sql).toContain('COUNT(s.goals) AS goal_rounds');
    expect(calls[0]!.sql).toContain('COUNT(s.assists) AS assist_rounds');
    expect(calls[0]!.sql).toContain("p.kind = 'regular'");
    expect(calls[0]!.sql).toContain('l.owner_user_id = ?');
    expect(calls[0]!.binds).toEqual(['l', 'o']);
  });

  it('reads with the owner or the round id', () => {
    const { q, calls } = build();
    q.selectRound('r', 'l', 'o');
    q.selectRoundScores('r');
    q.selectLeagueScores('l', 'o');
    q.selectRoundPlayers('r');
    q.selectLeagueRoundPlayers('l', 'o');
    expect(calls.map((c) => c.binds)).toEqual([
      ['r', 'l', 'o'],
      ['r'],
      ['l', 'o'],
      ['r'],
      ['l', 'o'],
    ]);
  });

  it('scopes the participants read to the owner and orders it by roster position', () => {
    const { q, calls } = build();
    q.selectLeagueRoundPlayers('l', 'o');
    expect(calls[0]!.sql).toContain('l.owner_user_id = ?');
    expect(calls[0]!.sql).toContain('ORDER BY p.position, p.id');
  });
});
