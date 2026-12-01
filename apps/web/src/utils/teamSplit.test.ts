import { describe, it, expect } from 'vitest';
import { describeTeamSplit, deriveTeamCount, MIN_TEAM_COUNT, MAX_TEAM_COUNT } from './teamSplit';
import source from '../../../../packages/shared/src/schemas/index.ts?raw';

describe('describeTeamSplit', () => {
  it('describes an even split', () => {
    expect(describeTeamSplit(6, 3)).toEqual({ summary: '6 jogadores, 3 times de 2', ready: true });
  });

  it('describes an uneven split with the larger teams first', () => {
    expect(describeTeamSplit(7, 3)).toEqual({
      summary: '7 jogadores, 3 times: 1 time de 3 e 2 de 2',
      ready: true,
    });
  });

  it('describes several larger teams', () => {
    expect(describeTeamSplit(8, 3).summary).toBe('8 jogadores, 3 times: 2 times de 3 e 1 de 2');
  });

  it('fills teams of the chosen size and leaves the rest to the last team', () => {
    expect(describeTeamSplit(16, 3, 6)).toEqual({
      summary: '16 jogadores, 3 times: 2 times de 6 e 1 de 4',
      ready: true,
    });
  });

  it('can leave a single player in the last team', () => {
    expect(describeTeamSplit(13, 3, 6).summary).toBe(
      '13 jogadores, 3 times: 2 times de 6 e 1 de 1'
    );
  });

  it('describes an even split with a team size', () => {
    expect(describeTeamSplit(12, 2, 6).summary).toBe('12 jogadores, 2 times de 6');
  });

  it('splits evenly when the team size does not need that many teams', () => {
    expect(describeTeamSplit(5, 2, 6).summary).toBe('5 jogadores, 2 times: 1 time de 3 e 1 de 2');
  });

  it('uses the singular for one player', () => {
    expect(describeTeamSplit(1, 2)).toEqual({
      summary: '1 jogador, 2 times: faltam 1 jogador para sortear',
      ready: false,
    });
  });

  it('asks for the missing players when there are too few', () => {
    expect(describeTeamSplit(0, 2)).toEqual({
      summary: '0 jogadores, 2 times: faltam 2 jogadores para sortear',
      ready: false,
    });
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
