import { describe, it, expect } from 'vitest';
import { FLAG_NAMES, PLAYER_ROLES } from '../index.js';
import type { LeagueDetail, LeagueSummary } from '../index.js';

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

  it('lists the auth and league flags, league last', () => {
    expect(FLAG_NAMES).toContain('auth');
    expect(FLAG_NAMES[FLAG_NAMES.length - 1]).toBe('league');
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
      players: [{ id: 'p1', name: 'Ana', kind: 'regular', position: 0 }],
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
