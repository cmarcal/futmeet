import { describe, expect, it } from 'vitest';
import {
  LeagueFull,
  LeagueNotAvailable,
  LeagueNotFound,
  LeaguePlayerNameTaken,
  LeaguePlayerNotFound,
  LeaguePlayerPositionInvalid,
  LeagueSignInRequired,
} from '../index.js';

describe('league errors', () => {
  it.each([
    [new LeagueNotAvailable(), 404, 'NOT_FOUND'],
    [new LeagueSignInRequired(), 401, 'UNAUTHORIZED'],
    [new LeagueNotFound('abc'), 404, 'LEAGUE_NOT_FOUND'],
    [new LeaguePlayerNameTaken(), 409, 'LEAGUE_PLAYER_NAME_TAKEN'],
    [new LeaguePlayerNotFound('p'), 404, 'LEAGUE_PLAYER_NOT_FOUND'],
    [new LeagueFull(), 409, 'LEAGUE_FULL'],
    [new LeaguePlayerPositionInvalid(), 400, 'INVALID_LEAGUE_PLAYER_POSITION'],
  ])('%o maps to status %i and code %s', (error, status, code) => {
    expect([error.statusCode, error.code]).toEqual([status, code]);
  });

  it('names the league that was not found', () => {
    expect(new LeagueNotFound('abc').message).toContain('abc');
  });
});
