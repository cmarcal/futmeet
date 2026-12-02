import { describe, it, expect } from 'vitest';
import { buildWhatsAppUrl, formatResultText, formatWaitingRoomText } from './shareResult';
import type { RoomDetails } from '@futmeet/shared/types';
import type { Team } from '../types';

const player = (name: string, priority = false) => ({
  id: name,
  name,
  priority,
  timestamp: new Date(0),
});

const noDetails: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
};

const teams: Team[] = [
  { id: 't1', name: 'Time 1', players: [player('Carla', true), player('Ana'), player('Bia')] },
  { id: 't2', name: 'Time 2', players: [player('Davi'), player('Edu', true)] },
];

describe('formatResultText', () => {
  it('writes one block per team with the count and numbered players, no star', () => {
    expect(formatResultText(teams)).toBe(
      [
        '*Time 1* (3)',
        '1. Carla',
        '2. Ana',
        '3. Bia',
        '',
        '*Time 2* (2)',
        '1. Davi',
        '2. Edu',
      ].join('\n')
    );
  });

  it.each([
    [
      { date: '2026-12-08', time: '19:00', placeName: 'Quadra' },
      '⚽ Times de terça-feira, 8 de dezembro, 19:00 · Quadra',
    ],
    [{ date: '2026-12-08' }, '⚽ Times de terça-feira, 8 de dezembro'],
    [{ placeName: 'Quadra' }, '⚽ Times · Quadra'],
  ])('puts the header %j on the first line', (patch, header) => {
    const text = formatResultText(teams, { ...noDetails, ...patch });
    expect(text.startsWith(`${header}\n\n*Time 1* (3)`)).toBe(true);
  });

  it('has no header without a when or a place', () => {
    expect(formatResultText(teams, { ...noDetails, costPerPlayerCents: 1200 })).toBe(
      formatResultText(teams)
    );
    expect(formatResultText(teams, noDetails)).toBe(formatResultText(teams));
  });

  it('ends with the result link only when a url is given', () => {
    expect(formatResultText(teams).includes('Resultado:')).toBe(false);
    expect(
      formatResultText(teams, undefined, 'http://x/results/1').endsWith(
        '\n\nResultado: http://x/results/1'
      )
    ).toBe(true);
  });

  it('keeps every player of 10 teams of 15 in one message', () => {
    const big: Team[] = Array.from({ length: 10 }, (_, t) => ({
      id: `t${t}`,
      name: `Time ${t + 1}`,
      players: Array.from({ length: 15 }, (_, p) => player(`J${t}x${p}`)),
    }));
    const text = formatResultText(big, { ...noDetails, placeName: 'Quadra' }, 'http://x');
    big.forEach((team) => team.players.forEach((p) => expect(text).toContain(`. ${p.name}\n`)));
    expect(text.match(/^\*Time /gm)).toHaveLength(10);
    expect(text).not.toContain('...');
    expect(text.split('\n').every((line) => line === line.trimEnd())).toBe(true);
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

  it('is unchanged without details or with all-null details', () => {
    const players = [player('Ana', true), player('Bia')];
    const base = formatWaitingRoomText(players, 'http://x/r');
    expect(formatWaitingRoomText(players, 'http://x/r', noDetails)).toBe(base);
    expect(formatWaitingRoomText([], 'http://x/r', noDetails)).toBe(
      formatWaitingRoomText([], 'http://x/r')
    );
  });

  it('puts the detail lines under the title', () => {
    const details = {
      date: '2026-12-08',
      time: '19:00',
      placeName: 'Quadra do Parque',
      mapUrl: null,
      costPerPlayerCents: 1200,
    };
    expect(formatWaitingRoomText([player('Ana'), player('Bia')], 'http://x/r', details)).toBe(
      [
        'FutMeet - Sala de Espera',
        '⚽ terça-feira, 8 de dezembro, 19:00',
        '📍 Quadra do Parque',
        '💰 R$ 12 por jogador',
        '',
        '1. Ana',
        '2. Bia',
        '',
        '2 confirmados',
        '',
        'Adicione seu nome e confirme sua presença:',
        'http://x/r',
      ].join('\n')
    );
    expect(formatWaitingRoomText([], 'u', details)).toBe(
      [
        'FutMeet - Sala de Espera',
        '⚽ terça-feira, 8 de dezembro, 19:00',
        '📍 Quadra do Parque',
        '💰 R$ 12 por jogador',
        '',
        'Adicione seu nome e confirme sua presença:',
        'u',
      ].join('\n')
    );
  });

  it('uses the singular for one player', () => {
    expect(formatWaitingRoomText([player('Ana')], 'u')).toContain('1 confirmado\n');
  });
});
