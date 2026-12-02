import { describe, it, expect } from 'vitest';
import { buildWhatsAppUrl, formatResultText, formatWaitingRoomText } from './shareResult';
import type { Team } from '../types';

const player = (name: string, priority = false) => ({
  id: name,
  name,
  priority,
  timestamp: new Date(0),
});

const teams: Team[] = [
  { id: 't1', name: 'Time 1', players: [player('Carla', true), player('Ana'), player('Bia')] },
  { id: 't2', name: 'Time 2', players: [player('Davi'), player('Edu', true)] },
];

describe('formatResultText', () => {
  it('writes one block per team with the count, numbered players and a star for priority', () => {
    expect(formatResultText(teams)).toBe(
      [
        '*Time 1* (3)',
        '1. Carla ⭐',
        '2. Ana',
        '3. Bia',
        '',
        '*Time 2* (2)',
        '1. Davi',
        '2. Edu ⭐',
      ].join('\n')
    );
  });

  it('has no trailing spaces on any line', () => {
    const lines = formatResultText(teams).split('\n');
    expect(lines.every((line) => line === line.trimEnd())).toBe(true);
  });

  it('writes only the header for a team without players', () => {
    expect(formatResultText([{ id: 't', name: 'Time 1', players: [] }])).toBe('*Time 1* (0)');
  });

  it('returns an empty string without teams', () => {
    expect(formatResultText([])).toBe('');
  });
});

describe('buildWhatsAppUrl', () => {
  it('encodes the text in a wa.me link', () => {
    const url = buildWhatsAppUrl('*Time 1* (1)\n1. Ana');
    expect(url).toBe('https://wa.me/?text=*Time%201*%20(1)%0A1.%20Ana');
    expect(decodeURIComponent(url.split('text=')[1])).toBe('*Time 1* (1)\n1. Ana');
  });
});

describe('formatWaitingRoomText', () => {
  it('has only the header and invite line for an empty list', () => {
    expect(formatWaitingRoomText([], 'http://x/r')).toBe(
      'FutMeet - Sala de Espera\n\nAdicione seu nome e confirme sua presença:\nhttp://x/r'
    );
  });

  it('numbers players, marks priority and counts confirmados', () => {
    expect(formatWaitingRoomText([player('Ana', true), player('Bia')], 'http://x/r')).toBe(
      [
        'FutMeet - Sala de Espera',
        '',
        '1. Ana (prioridade)',
        '2. Bia',
        '',
        '2 confirmados',
        '',
        'Adicione seu nome e confirme sua presença:',
        'http://x/r',
      ].join('\n')
    );
  });

  it('uses the singular for one player', () => {
    expect(formatWaitingRoomText([player('Ana')], 'u')).toContain('1 confirmado\n');
  });
});
