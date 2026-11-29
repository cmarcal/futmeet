import { describe, it, expect } from 'vitest';
import { getTeamSizes, describeTeamSplit } from './teamSplit';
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
