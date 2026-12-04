import { describe, it, expect } from 'vitest';
import { OUTFIELD_ROLES, ROLE_META, ROLES, countByRole, splitGoalkeepers } from './roles';

describe('ROLE_META', () => {
  it('has a label, a short tag and an icon for every role', () => {
    expect(ROLES.map((role) => ROLE_META[role].label)).toEqual([
      'Goleiro',
      'Defesa',
      'Meio',
      'Ataque',
    ]);
    expect(ROLES.map((role) => ROLE_META[role].short)).toEqual(['GOL', 'DEF', 'MEI', 'ATA']);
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
    expect(countByRole(players)).toEqual({
      goalkeeper: 0,
      defender: 2,
      midfielder: 0,
      attacker: 1,
      none: 2,
    });
  });

  it('counts goalkeepers', () => {
    expect(
      countByRole([{ role: 'goalkeeper' as const }, { role: 'goalkeeper' as const }, {}])
    ).toMatchObject({
      goalkeeper: 2,
      none: 1,
    });
  });

  it('returns zeros for an empty list', () => {
    expect(countByRole([])).toEqual({
      goalkeeper: 0,
      defender: 0,
      midfielder: 0,
      attacker: 0,
      none: 0,
    });
  });
});

describe('splitGoalkeepers', () => {
  it('separates goalkeepers from the other players and keeps the order', () => {
    const a = { id: 'a', role: 'goalkeeper' as const };
    const b = { id: 'b', role: 'defender' as const };
    const c = { id: 'c' } as { id: string; role?: 'goalkeeper' };
    const d = { id: 'd', role: 'goalkeeper' as const };
    expect(splitGoalkeepers([a, b, c, d])).toEqual({ goalkeepers: [a, d], outfield: [b, c] });
  });

  it('returns two empty lists for an empty list', () => {
    expect(splitGoalkeepers([])).toEqual({ goalkeepers: [], outfield: [] });
  });
});

describe('OUTFIELD_ROLES', () => {
  it('is every role except goalkeeper, in order', () => {
    expect(OUTFIELD_ROLES).toEqual(['defender', 'midfielder', 'attacker']);
  });
});
