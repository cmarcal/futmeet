import { describe, it, expect } from 'vitest';
import { ROLE_META, ROLES, countByRole } from './roles';

describe('ROLE_META', () => {
  it('has a label, a short tag and an icon for every role', () => {
    expect(ROLES.map((role) => ROLE_META[role].label)).toEqual(['Defesa', 'Meio', 'Ataque']);
    expect(ROLES.map((role) => ROLE_META[role].short)).toEqual(['DEF', 'MEI', 'ATA']);
    for (const role of ROLES) expect(ROLE_META[role].Icon).toBeDefined();
  });
});

describe('countByRole', () => {
  it('counts every role and the players without one', () => {
    const players = [
      { role: 'defender' as const },
      { role: 'defender' as const },
      { role: 'attacker' as const },
      {},
      { role: undefined },
    ];
    expect(countByRole(players)).toEqual({ defender: 2, midfielder: 0, attacker: 1, none: 2 });
  });

  it('returns zeros for an empty list', () => {
    expect(countByRole([])).toEqual({ defender: 0, midfielder: 0, attacker: 0, none: 0 });
  });
});
