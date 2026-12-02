import { describe, it, expect } from 'vitest';
import { splitCost } from '../splitCost.js';

describe('splitCost', () => {
  it('divides a total between the players', () => {
    expect(splitCost({ amountCents: 12000, type: 'total' }, 10)).toEqual({
      totalCents: 12000,
      perPlayerCents: 1200,
    });
  });

  it('multiplies a per-player price by the players', () => {
    expect(splitCost({ amountCents: 1500, type: 'per_player' }, 8)).toEqual({
      totalCents: 12000,
      perPlayerCents: 1500,
    });
  });

  it('rounds the per-player value up to the cent so the total is covered', () => {
    const split = splitCost({ amountCents: 10000, type: 'total' }, 3);
    expect(split).toEqual({ totalCents: 10000, perPlayerCents: 3334 });
    expect(split!.perPlayerCents * 3).toBeGreaterThanOrEqual(10000);
  });

  it('keeps an exact division exact', () => {
    expect(splitCost({ amountCents: 9000, type: 'total' }, 3)!.perPlayerCents).toBe(3000);
  });

  it('handles a free game', () => {
    expect(splitCost({ amountCents: 0, type: 'total' }, 4)).toEqual({
      totalCents: 0,
      perPlayerCents: 0,
    });
  });

  it('returns null without players', () => {
    expect(splitCost({ amountCents: 10000, type: 'total' }, 0)).toBeNull();
    expect(splitCost({ amountCents: 1000, type: 'per_player' }, 0)).toBeNull();
  });

  it('returns null without a cost', () => {
    expect(splitCost(null, 10)).toBeNull();
  });
});
