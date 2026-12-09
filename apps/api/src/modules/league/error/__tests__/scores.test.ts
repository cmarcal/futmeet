import { describe, expect, it } from 'vitest';
import { LeagueRoundLocked, LeagueRoundNotFound, LeagueScorePlayerNotEligible } from '../index.js';

describe('league score errors', () => {
  it.each([
    [new LeagueRoundNotFound('r1'), 404, 'LEAGUE_ROUND_NOT_FOUND'],
    [new LeagueRoundLocked('r1'), 409, 'ROUND_LOCKED'],
    [new LeagueScorePlayerNotEligible(), 400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE'],
  ])('%o maps to status %i and code %s', (error, status, code) => {
    expect([error.statusCode, error.code]).toEqual([status, code]);
  });

  it('names the round', () => {
    expect(new LeagueRoundNotFound('r1').message).toContain('r1');
  });
});
