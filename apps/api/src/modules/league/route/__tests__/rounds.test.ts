import { describe, expect, it } from 'vitest';
import { createRoundBodySchema, MAX_ROTATING_PER_ROUND } from '../rounds.js';

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('createRoundBodySchema', () => {
  it('defaults to no rotating players', () => {
    expect(createRoundBodySchema.parse({})).toEqual({ rotatingPlayerIds: [] });
  });

  it('accepts up to the maximum number of uuids and rejects one more', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => uuid(i));
    expect(
      createRoundBodySchema.safeParse({ rotatingPlayerIds: ids(MAX_ROTATING_PER_ROUND) }).success
    ).toBe(true);
    expect(
      createRoundBodySchema.safeParse({ rotatingPlayerIds: ids(MAX_ROTATING_PER_ROUND + 1) })
        .success
    ).toBe(false);
  });

  it('rejects ids that are not uuids', () => {
    expect(createRoundBodySchema.safeParse({ rotatingPlayerIds: ['abc'] }).success).toBe(false);
  });
});
