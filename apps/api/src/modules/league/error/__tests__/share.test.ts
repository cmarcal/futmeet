import { describe, expect, it } from 'vitest';
import { LeagueNotAvailable, SharedLeagueNotFound } from '../index.js';

describe('SharedLeagueNotFound', () => {
  it('is the same 404 as a disabled feature, so a revoked link reveals nothing', () => {
    const missing = new SharedLeagueNotFound();
    const off = new LeagueNotAvailable();
    expect([missing.statusCode, missing.code, missing.message]).toEqual([
      off.statusCode,
      off.code,
      off.message,
    ]);
    expect(missing.statusCode).toBe(404);
  });
});
