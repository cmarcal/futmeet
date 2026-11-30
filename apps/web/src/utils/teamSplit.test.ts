import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  getTeamSizes,
  describeTeamSplit,
  deriveTeamCount,
  MIN_TEAM_COUNT,
  MAX_TEAM_COUNT,
} from './teamSplit';
import { sortTeams } from './teamSorter';
import type { Player } from '../types';

const makePlayers = (count: number): Player[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p${i}`,
    name: `P${i}`,
    timestamp: new Date(0),
    priority: i % 3 === 0,
  }));

describe('getTeamSizes', () => {
  it('splits evenly', () => {
    expect(getTeamSizes(6, 3)).toEqual([2, 2, 2]);
  });

  it('gives the extra players to the first teams', () => {
    expect(getTeamSizes(7, 3)).toEqual([3, 2, 2]);
  });

  it('returns an empty list for fewer than two teams', () => {
    expect(getTeamSizes(5, 1)).toEqual([]);
  });

  it('matches the sorter for every count', () => {
    for (let teams = 2; teams <= 10; teams++) {
      for (let players = 0; players <= 30; players++) {
        const sorted = sortTeams(makePlayers(players), teams).map((t) => t.players.length);
        expect([...getTeamSizes(players, teams)].sort()).toEqual([...sorted].sort());
      }
    }
  });
});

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
    const source = readFileSync(
      resolve(process.cwd(), '../../packages/shared/src/schemas/index.ts'),
      'utf8'
    );
    expect(source).toContain(`export const TEAM_COUNT_MIN = ${MIN_TEAM_COUNT};`);
    expect(source).toContain(`export const TEAM_COUNT_MAX = ${MAX_TEAM_COUNT};`);
  });
});
