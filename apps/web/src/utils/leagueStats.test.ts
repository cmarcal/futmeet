import { describe, it, expect } from 'vitest';
import type { LeaguePlayerStats } from '@futmeet/shared/types';
import {
  formatDecimal,
  rankAssisters,
  rankAttendance,
  rankGoalsPerGame,
  rankScorers,
} from './leagueStats';

const stat = (playerId: string, over: Partial<LeaguePlayerStats> = {}): LeaguePlayerStats => ({
  playerId,
  goals: 0,
  assists: 0,
  goalRounds: 0,
  assistRounds: 0,
  played: 0,
  ...over,
});

const stats = [
  stat('ana', { goals: 4, goalRounds: 2, assists: 1, assistRounds: 2, played: 3 }),
  stat('bia', { goals: 4, goalRounds: 4, assists: 3, assistRounds: 1, played: 4 }),
  stat('caio', { goals: 1, goalRounds: 1, played: 1 }),
  stat('davi'),
];

describe('formatDecimal', () => {
  it.each([
    [0, '0,0'],
    [1.5, '1,5'],
    [2, '2,0'],
    [0.333, '0,3'],
  ])('formats %d as %s', (value, text) => {
    expect(formatDecimal(value)).toBe(text);
  });
});

describe('rankScorers', () => {
  it('orders by goals, shares the position on a tie and drops players without goals', () => {
    const ranked = rankScorers(stats);
    expect(ranked.map((r) => [r.playerId, r.position, r.label])).toEqual([
      ['ana', 1, '4'],
      ['bia', 1, '4'],
      ['caio', 3, '1'],
    ]);
    expect(ranked[2]!.detail).toBe('1 rodada com gols anotados');
    expect(ranked[0]!.detail).toBe('2 rodadas com gols anotados');
  });

  it('is empty when nobody scored', () => {
    expect(rankScorers([stat('a'), stat('b')])).toEqual([]);
  });
});

describe('rankAssisters', () => {
  it('orders by assists and drops players without any', () => {
    const ranked = rankAssisters(stats);
    expect(ranked.map((r) => [r.playerId, r.position, r.label])).toEqual([
      ['bia', 1, '3'],
      ['ana', 2, '1'],
    ]);
    expect(ranked[0]!.detail).toBe('1 rodada com assistências anotadas');
  });
});

describe('rankGoalsPerGame', () => {
  it('divides only by the rounds where goals were recorded and skips players with none recorded', () => {
    const ranked = rankGoalsPerGame(stats);
    expect(ranked.map((r) => [r.playerId, r.position, r.label])).toEqual([
      ['ana', 1, '2,0'],
      ['bia', 2, '1,0'],
      ['caio', 2, '1,0'],
    ]);
    expect(ranked[0]!.detail).toBe('4 gols em 2 rodadas');
    expect(ranked[2]!.detail).toBe('1 gol em 1 rodada');
  });

  it('keeps a recorded zero as an average of 0,0', () => {
    expect(rankGoalsPerGame([stat('a', { goalRounds: 2 })])[0]).toMatchObject({
      label: '0,0',
      detail: '0 gols em 2 rodadas',
    });
  });
});

describe('rankAttendance', () => {
  it('shows the share of the rounds held, rounded, most present first', () => {
    const ranked = rankAttendance(stats, 4);
    expect(ranked.map((r) => [r.playerId, r.position, r.label, r.detail])).toEqual([
      ['bia', 1, '100%', '4 de 4 rodadas'],
      ['ana', 2, '75%', '3 de 4 rodadas'],
      ['caio', 3, '25%', '1 de 4 rodadas'],
      ['davi', 4, '0%', '0 de 4 rodadas'],
    ]);
  });

  it('says "rodada" for a single round and has nothing to rank before the first one', () => {
    expect(rankAttendance([stat('a', { played: 1 })], 1)[0]!.detail).toBe('1 de 1 rodada');
    expect(rankAttendance(stats, 0)).toEqual([]);
  });
});
