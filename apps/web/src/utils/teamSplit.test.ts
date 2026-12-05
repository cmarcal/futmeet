import { describe, it, expect } from 'vitest';
import {
  capacityFullMessage,
  describeCapacity,
  describeTeamSplit,
  describeUnevenSplit,
  defaultPlayersPerTeam,
  maxPlayersPerTeam,
  deriveTeamCount,
  MIN_TEAM_COUNT,
  MAX_TEAM_COUNT,
} from './teamSplit';
import source from '../../../../packages/shared/src/schemas/index.ts?raw';

describe('describeTeamSplit', () => {
  it('describes an even split', () => {
    expect(describeTeamSplit(6, 3)).toEqual({
      total: 'Total: 6 jogadores · 3 times',
      detail: '3 times de 2',
      ready: true,
    });
  });

  it('describes an uneven split with the larger teams first', () => {
    expect(describeTeamSplit(7, 3).detail).toBe('1 time de 3 e 2 de 2');
    expect(describeTeamSplit(8, 3).detail).toBe('2 times de 3 e 1 de 2');
  });

  it('fills teams of the chosen size and leaves the rest to the last team', () => {
    expect(describeTeamSplit(16, 3, 6)).toEqual({
      total: 'Total: 16 jogadores · 3 times',
      detail: '2 times de 6 e 1 de 4',
      ready: true,
    });
  });

  it('can leave a single player in the last team', () => {
    expect(describeTeamSplit(13, 3, 6).detail).toBe('2 times de 6 e 1 de 1');
  });

  it('describes an even split with a team size', () => {
    expect(describeTeamSplit(12, 2, 6)).toEqual({
      total: 'Total: 12 jogadores · 2 times',
      detail: '2 times de 6',
      ready: true,
    });
  });

  it('splits evenly when the team size does not need that many teams', () => {
    expect(describeTeamSplit(5, 2, 6).detail).toBe('1 time de 3 e 1 de 2');
  });

  it('uses the singular for one player', () => {
    expect(describeTeamSplit(1, 2)).toEqual({
      total: 'Total: 1 jogador · 2 times',
      detail: 'Faltam 1 jogador para sortear',
      ready: false,
    });
  });

  it('asks for the missing players when there are none', () => {
    expect(describeTeamSplit(0, 2)).toEqual({
      total: 'Total: 0 jogadores · 2 times',
      detail: 'Faltam 2 jogadores para sortear',
      ready: false,
    });
  });

  it('is ready when players equal teams and not one below', () => {
    expect(describeTeamSplit(2, 2).ready).toBe(true);
    expect(describeTeamSplit(1, 2).ready).toBe(false);
  });
});

describe('deriveTeamCount', () => {
  it('uses ceil(players / playersPerTeam)', () => {
    expect(deriveTeamCount(12, 6)).toBe(2);
    expect(deriveTeamCount(13, 6)).toBe(3);
    expect(deriveTeamCount(18, 6)).toBe(3);
    expect(deriveTeamCount(13, 5)).toBe(3);
  });

  it('never goes below 2 teams, even with no players', () => {
    expect(deriveTeamCount(0, 6)).toBe(2);
    expect(deriveTeamCount(5, 6)).toBe(2);
    expect(deriveTeamCount(8, 15)).toBe(2);
  });

  it('never goes above 10 teams', () => {
    expect(deriveTeamCount(50, 1)).toBe(10);
    expect(deriveTeamCount(100, 6)).toBe(10);
  });

  it('treats a per-team value below 1 as 1', () => {
    expect(deriveTeamCount(4, 0)).toBe(4);
  });
});

describe('team count limits', () => {
  it('match the limits of the shared schema', () => {
    expect(source).toContain(`export const TEAM_COUNT_MIN = ${MIN_TEAM_COUNT};`);
    expect(source).toContain(`export const TEAM_COUNT_MAX = ${MAX_TEAM_COUNT};`);
  });
});

describe('describeUnevenSplit', () => {
  it('warns with a suggestion for 12 players at 7 per team', () => {
    expect(describeUnevenSplit(12, 2, 7)).toBe(
      'Times desiguais: 7 e 5. Com 6 por time: 2 times de 6.'
    );
  });

  it('stays quiet for 12 players at 6 per team', () => {
    expect(describeUnevenSplit(12, 2, 6)).toBeNull();
  });

  it('stays quiet when the sizes differ by one', () => {
    expect(describeUnevenSplit(13, 2, 7)).toBeNull();
  });

  it('stays quiet when the draw cannot run yet', () => {
    expect(describeUnevenSplit(1, 2, 6)).toBeNull();
  });

  it('names the sizes without a suggestion when no even split exists', () => {
    expect(describeUnevenSplit(11, 2, 8)).toBe('Times desiguais: 8 e 3.');
  });

  it('suggests the even split closest to the chosen size', () => {
    expect(describeUnevenSplit(16, 3, 6)).toBe(
      'Times desiguais: 6 e 4. Com 8 por time: 2 times de 8.'
    );
  });
});

describe('describeCapacity', () => {
  it('is null without vagas', () => {
    expect(describeCapacity(5, null)).toBeNull();
  });

  it('shows free spots below the limit', () => {
    expect(describeCapacity(10, 12)).toEqual({ label: '10 / 12', free: '2 livres', full: false });
    expect(describeCapacity(11, 12)).toEqual({ label: '11 / 12', free: '1 livre', full: false });
  });

  it('has no free spots label when full', () => {
    expect(describeCapacity(12, 12)).toEqual({ label: '12 / 12', free: null, full: true });
  });
});

describe('capacityFullMessage', () => {
  it('names the player and the limit', () => {
    expect(capacityFullMessage('Marcos', 12)).toBe(
      'Vagas completas (12 / 12). Marcos não foi adicionado.'
    );
  });
});

describe('defaultPlayersPerTeam', () => {
  it.each([
    [null, 6],
    [14, 6],
    [13, 6],
    [12, 6],
    [11, 5],
    [10, 5],
    [9, 4],
    [7, 3],
    [5, 2],
    [3, 1],
    [2, 1],
    [1, 1],
    [0, 1],
  ])('maps vagas %s to %s per team', (maxPlayers, expected) => {
    expect(defaultPlayersPerTeam(maxPlayers)).toBe(expected);
  });
});

describe('maxPlayersPerTeam', () => {
  it.each([
    [null, 15],
    [40, 15],
    [30, 15],
    [15, 7],
    [14, 7],
    [11, 5],
    [4, 2],
    [3, 1],
    [2, 1],
    [1, 1],
    [0, 1],
  ])('maps vagas %s to a maximum of %s per team', (maxPlayers, expected) => {
    expect(maxPlayersPerTeam(maxPlayers)).toBe(expected);
  });
});
