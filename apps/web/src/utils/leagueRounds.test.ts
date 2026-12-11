import { describe, it, expect } from 'vitest';
import type { LeagueHistoryRound, LeaguePlayer } from '@futmeet/shared/types';
import { ApiError } from '../api/client';
import { getScoresErrorMessage, playedRound, rotatingNames, scoreRows } from './leagueRounds';

const player = (id: string, name: string, kind: 'regular' | 'rotating'): LeaguePlayer => ({
  id,
  name,
  kind,
  role: null,
  position: 0,
});
const players = [
  player('a', 'Ana', 'regular'),
  player('b', 'Bia', 'regular'),
  player('c', 'Caio', 'rotating'),
  player('d', 'Davi', 'rotating'),
];
const round = (overrides: Partial<LeagueHistoryRound> = {}): LeagueHistoryRound => ({
  id: 'r1',
  number: 1,
  roomId: 'room',
  createdAt: '2026-12-01T20:00:00Z',
  playerIds: ['a', 'c', 'd'],
  scores: [{ playerId: 'a', valueTenths: 85, goals: 2, assists: null }],
  bestOfWeek: null,
  ...overrides,
});

describe('playedRound', () => {
  it('keeps only the players listed on the round', () => {
    expect(playedRound(round(), players).map((p) => p.id)).toEqual(['a', 'c', 'd']);
  });

  it('falls back to every player for a round created before playerIds existed', () => {
    expect(playedRound(round({ playerIds: [] }), players)).toBe(players);
  });
});

describe('scoreRows', () => {
  it('lists the regulars who played with their saved values, and graded rotating players as read-only', () => {
    const rows = scoreRows(
      round({
        scores: [
          { playerId: 'a', valueTenths: 85, goals: 2, assists: null },
          { playerId: 'c', valueTenths: 70, goals: null, assists: 1 },
        ],
      }),
      players
    );
    expect(rows).toEqual([
      { playerId: 'a', name: 'Ana', valueTenths: 85, goals: 2, assists: null, editable: true },
      { playerId: 'c', name: 'Caio', valueTenths: 70, goals: null, assists: 1, editable: false },
    ]);
  });

  it('shows a regular without a grade as an empty editable row', () => {
    const rows = scoreRows(round({ playerIds: ['b'], scores: [] }), players);
    expect(rows).toEqual([
      { playerId: 'b', name: 'Bia', valueTenths: null, goals: null, assists: null, editable: true },
    ]);
  });
});

describe('rotatingNames', () => {
  it('names the rotating players who played without a grade', () => {
    expect(rotatingNames(round(), players)).toEqual(['Caio', 'Davi']);
  });

  it('leaves out a rotating player who has a grade', () => {
    const graded = round({
      scores: [{ playerId: 'c', valueTenths: 70, goals: null, assists: null }],
    });
    expect(rotatingNames(graded, players)).toEqual(['Davi']);
  });

  it('is empty for a round created before playerIds existed', () => {
    expect(rotatingNames(round({ playerIds: [] }), players)).toEqual([]);
  });
});

describe('getScoresErrorMessage', () => {
  it('explains a player who is no longer eligible', () => {
    const error = new ApiError(409, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE', 'x');
    expect(getScoresErrorMessage(error)).toMatch(/não é fixo nesta rodada/);
  });

  it('falls back to the generic API message', () => {
    expect(getScoresErrorMessage(new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).not.toMatch(
      /não é fixo/
    );
  });
});
