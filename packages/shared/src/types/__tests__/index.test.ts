import { describe, it, expect } from 'vitest';
import { PLAYER_ROLES } from '../index.js';

describe('PLAYER_ROLES', () => {
  it('lists the roles in balancing order', () => {
    expect(PLAYER_ROLES).toEqual(['goalkeeper', 'defender', 'midfielder', 'attacker']);
  });
});
