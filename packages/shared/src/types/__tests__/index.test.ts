import { describe, it, expect } from 'vitest';
import { FLAG_NAMES, PLAYER_ROLES } from '../index.js';

describe('PLAYER_ROLES', () => {
  it('lists the roles in balancing order', () => {
    expect(PLAYER_ROLES).toEqual(['goalkeeper', 'defender', 'midfielder', 'attacker']);
  });
});

describe('FLAG_NAMES', () => {
  it('is a list of lowercase, hyphenated names', () => {
    expect(Array.isArray(FLAG_NAMES)).toBe(true);
    for (const name of FLAG_NAMES) expect(name).toMatch(/^[a-z][a-z0-9-]{0,49}$/);
  });

  it('lists the flags the app knows', () => {
    expect(FLAG_NAMES).toEqual(['auth', 'league']);
  });

  it('has no duplicates', () => {
    expect(new Set(FLAG_NAMES).size).toBe(FLAG_NAMES.length);
  });
});
