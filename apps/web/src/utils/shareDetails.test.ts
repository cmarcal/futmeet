import { describe, it, expect } from 'vitest';
import type { RoomDetails } from '@futmeet/shared/types';
import {
  formatInviteDetailLines,
  formatPlace,
  formatShortDate,
  formatTeamsHeader,
  formatWhen,
} from './shareDetails';

const empty: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const d = (patch: Partial<RoomDetails>): RoomDetails => ({ ...empty, ...patch });

describe('formatShortDate', () => {
  it('writes weekday, day and month in Portuguese without the year', () => {
    expect(formatShortDate('2026-12-08')).toBe('terça-feira, 8 de dezembro');
  });

  it('does not shift dates near midnight', () => {
    expect(formatShortDate('2026-12-31')).toBe('quinta-feira, 31 de dezembro');
    expect(formatShortDate('2026-01-01')).toBe('quinta-feira, 1 de janeiro');
  });
});

describe('formatWhen', () => {
  it.each([
    [{ date: '2026-12-08' }, 'terça-feira, 8 de dezembro'],
    [{ time: '19:00' }, '19:00'],
    [{ date: '2026-12-08', time: '19:00' }, 'terça-feira, 8 de dezembro, 19:00'],
    [{}, null],
  ])('%j', (patch, expected) => {
    expect(formatWhen(d(patch))).toBe(expected);
  });
});

describe('formatPlace', () => {
  it.each([
    [{ placeName: 'Quadra do Parque' }, 'Quadra do Parque'],
    [{ mapUrl: 'Rua A, 10' }, 'Rua A, 10'],
    [{ mapUrl: 'https://maps.example/x' }, 'https://maps.example/x'],
    [{ placeName: 'Quadra', mapUrl: 'Rua A, 10' }, 'Quadra · Rua A, 10'],
    [{ placeName: 'Quadra', mapUrl: 'https://maps.example/x' }, 'Quadra · https://maps.example/x'],
    [{}, null],
  ])('%j', (patch, expected) => {
    expect(formatPlace(d(patch))).toBe(expected);
  });
});

describe('formatInviteDetailLines', () => {
  const when = '⚽ terça-feira, 8 de dezembro, 19:00';
  const place = '📍 Quadra';
  const cost = '💰 R$ 12 por jogador';
  const cases = Array.from({ length: 16 }, (_, i) => i);

  it.each(cases)('combination %i', (mask) => {
    const details = d({
      ...(mask & 1 ? { date: '2026-12-08', time: '19:00' } : {}),
      ...(mask & 2 ? { placeName: 'Quadra' } : {}),
      ...(mask & 4 ? { costPerPlayerCents: 1200, maxPlayers: null } : {}),
      ...(mask & 8 ? { mapUrl: null } : {}),
    });
    const expected = [
      mask & 1 ? when : null,
      mask & 2 ? place : null,
      mask & 4 ? cost : null,
    ].filter(Boolean);
    expect(formatInviteDetailLines(details)).toEqual(expected);
  });

  it('adds the vagas line last', () => {
    expect(
      formatInviteDetailLines(d({ time: '19:00', costPerPlayerCents: 1200, maxPlayers: 12 }))
    ).toEqual(['⚽ 19:00', '💰 R$ 12 por jogador', '👥 12 vagas']);
    expect(formatInviteDetailLines(d({ maxPlayers: 12 }))).toEqual(['👥 12 vagas']);
  });

  it('keeps cents in the cost and adds no total', () => {
    expect(formatInviteDetailLines(d({ costPerPlayerCents: 1250, maxPlayers: null }))).toEqual([
      '💰 R$ 12,50 por jogador',
    ]);
  });

  it('is empty when nothing is set', () => {
    expect(formatInviteDetailLines(empty)).toEqual([]);
  });

  it('counts a zero cost as set', () => {
    expect(formatInviteDetailLines(d({ costPerPlayerCents: 0, maxPlayers: null }))).toEqual([
      '💰 R$ 0 por jogador',
    ]);
  });
});

describe('formatTeamsHeader', () => {
  it('has when and place', () => {
    expect(formatTeamsHeader(d({ date: '2026-12-08', time: '19:00', placeName: 'Quadra' }))).toBe(
      '⚽ Times de terça-feira, 8 de dezembro, 19:00 · Quadra'
    );
  });
  it('has only when', () => {
    expect(formatTeamsHeader(d({ time: '19:00' }))).toBe('⚽ Times de 19:00');
  });
  it('has only place', () => {
    expect(formatTeamsHeader(d({ placeName: 'Quadra' }))).toBe('⚽ Times · Quadra');
  });
  it('is null with neither, even with a cost', () => {
    expect(formatTeamsHeader(d({ costPerPlayerCents: 1200, maxPlayers: null }))).toBeNull();
  });
});
