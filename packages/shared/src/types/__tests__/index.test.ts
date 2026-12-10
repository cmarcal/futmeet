import { describe, it, expect } from 'vitest';
import { FLAG_NAMES, PLAYER_ROLES } from '../index.js';
import type { LeagueDetail, LeagueHistory, LeagueRound, LeagueSummary } from '../index.js';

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
    expect(FLAG_NAMES).toEqual(['auth', 'league', 'league-scores', 'league-balanced-draw']);
  });

  it('has no duplicates', () => {
    expect(new Set(FLAG_NAMES).size).toBe(FLAG_NAMES.length);
  });
});

describe('league types', () => {
  it('describe a summary and a detail with typed players', () => {
    const summary: LeagueSummary = {
      id: 'l1',
      name: 'Quinta',
      createdAt: '2026-12-01T10:00:00Z',
      playerCount: 1,
      placeName: null,
    };
    const detail: LeagueDetail = {
      id: summary.id,
      name: summary.name,
      createdAt: summary.createdAt,
      players: [{ id: 'p1', name: 'Ana', kind: 'regular', role: 'defender', position: 0 }],
      details: {
        placeName: 'Arena Sul',
        mapUrl: null,
        playTime: '20:30',
        costPerPlayerCents: 1200,
        maxPlayers: null,
      },
    };
    expect(detail.players).toHaveLength(summary.playerCount);
    expect(detail.details.placeName).toBe('Arena Sul');
  });
});

describe('league round type', () => {
  it('links a round number to its room', () => {
    const round: LeagueRound = {
      id: 'r1',
      number: 2,
      roomId: 'abcdefghijklmnopqrstu',
      createdAt: '2026-12-08T20:00:00Z',
    };
    expect(round.number).toBe(2);
    expect(round.roomId).toHaveLength(21);
  });

  it('lets a player have no role', () => {
    const player: LeagueDetail['players'][number] = {
      id: 'p2',
      name: 'Bia',
      kind: 'rotating',
      role: null,
      position: 1,
    };
    expect(player.role).toBeNull();
  });
});

describe('league history type', () => {
  it('carries rounds with their grades and the averages', () => {
    const history: LeagueHistory = {
      rounds: [
        {
          id: 'r1',
          number: 1,
          roomId: 'abcdefghijklmnopqrstu',
          createdAt: '2026-12-08T20:00:00Z',
          playerIds: ['p1', 'p2'],
          scores: [{ playerId: 'p1', valueTenths: 90, goals: 2, assists: null }],
          bestOfWeek: { playerIds: ['p1'], valueTenths: 90 },
        },
      ],
      averages: [{ playerId: 'p1', averageTenths: 90, rounds: 1 }],
      stats: [{ playerId: 'p1', goals: 2, assists: 0, goalRounds: 1, assistRounds: 1, played: 1 }],
    };
    expect(history.rounds[0]?.playerIds).toEqual(['p1', 'p2']);
    expect(history.rounds[0]?.bestOfWeek?.valueTenths).toBe(90);
    expect(history.rounds[0]?.scores[0]).toMatchObject({ goals: 2, assists: null });
    expect(history.averages[0]?.rounds).toBe(1);
  });
});
