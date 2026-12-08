import { describe, expect, it } from 'vitest';
import { LeagueEmptyRound, LeaguePlayerNotRotating, LeagueRoundConflict } from '../index.js';

describe('league round errors', () => {
  it.each([
    [new LeagueEmptyRound(), 400, 'LEAGUE_EMPTY_ROUND'],
    [new LeaguePlayerNotRotating(), 400, 'LEAGUE_PLAYER_NOT_ROTATING'],
    [new LeagueRoundConflict(), 409, 'LEAGUE_ROUND_CONFLICT'],
  ])('%o maps to status %i and code %s', (error, status, code) => {
    expect([error.statusCode, error.code]).toEqual([status, code]);
  });
});
