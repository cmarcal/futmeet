import { describe, it, expect } from 'vitest';
import type { LeagueHistoryRound } from '@futmeet/shared/types';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  buildCard,
  describeCard,
  drawCard,
  formatCardDate,
  readCardColors,
  type CardContext,
} from './leagueCard';

const colors = {
  top: 'top',
  bottom: 'bottom',
  accent: 'accent',
  text: 'text',
  subtle: 'subtle',
};

const players = [
  { id: 'p1', name: 'Diego' },
  { id: 'p2', name: 'Marcos' },
  { id: 'p3', name: 'Ana' },
];

const round = (over: Partial<LeagueHistoryRound> = {}): LeagueHistoryRound => ({
  id: 'r1',
  number: 12,
  roomId: 'room',
  createdAt: '2026-12-10T23:30:00Z',
  playerIds: ['p1', 'p2', 'p3'],
  scores: [
    { playerId: 'p1', valueTenths: 90, goals: 3, assists: 0 },
    { playerId: 'p2', valueTenths: 70, goals: 0, assists: 2 },
    { playerId: 'p3', valueTenths: 60, goals: null, assists: null },
  ],
  bestOfWeek: { playerIds: ['p1'], valueTenths: 90 },
  ...over,
});

/** A fake context that records what is drawn. */
const fakeContext = () => {
  const texts: string[] = [];
  const fonts: Record<string, string> = {};
  const fills: Record<string, unknown> = {};
  const aligns: Record<string, string> = {};
  const places: Record<string, { x: number; y: number }> = {};
  const calls: string[] = [];
  const images: number[][] = [];
  const ctx = {
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 0,
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    beginPath: () => calls.push('beginPath'),
    arc: () => calls.push('arc'),
    clip: () => calls.push('clip'),
    fill: () => calls.push('fill'),
    stroke: () => calls.push('stroke'),
    fillRect: () => calls.push('fillRect'),
    fillText: (value: string, x: number, y: number) => {
      texts.push(value);
      fonts[value] = ctx.font;
      fills[value] = ctx.fillStyle;
      aligns[value] = ctx.textAlign;
      places[value] = { x, y };
    },
    drawImage: (_img: unknown, ...rest: number[]) => images.push(rest),
    // Each character is 30px wide, so long names force the font size down.
    measureText: (value: string) => ({ width: value.length * 30 }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  return { ctx: ctx as unknown as CardContext, texts, fonts, fills, aligns, places, calls, images };
};

describe('formatCardDate', () => {
  it('formats as dd/mm/yyyy in UTC', () => {
    expect(formatCardDate('2026-12-10T23:30:00Z')).toBe('10/12/2026');
    expect(formatCardDate('2026-01-05T00:00:00Z')).toBe('05/01/2026');
  });
});

describe('buildCard', () => {
  it('is null without grades or when no winner is in the roster', () => {
    expect(buildCard(round({ scores: [], bestOfWeek: null }), players, 'Racha')).toBeNull();
    expect(buildCard(round(), [], 'Racha')).toBeNull();
  });

  it('builds the winner with the round stats', () => {
    expect(buildCard(round(), players, 'Racha')).toEqual({
      leagueName: 'Racha',
      roundNumber: 12,
      date: '10/12/2026',
      winners: [{ name: 'Diego', valueTenths: 90, goals: 3, assists: 0 }],
    });
  });

  it('puts every tied player on the card', () => {
    const tied = round({
      scores: [
        { playerId: 'p1', valueTenths: 90, goals: 2, assists: null },
        { playerId: 'p2', valueTenths: 90, goals: 2, assists: null },
        { playerId: 'p3', valueTenths: 60, goals: 1, assists: null },
      ],
      bestOfWeek: { playerIds: ['p1', 'p2'], valueTenths: 90 },
    });
    const card = buildCard(tied, players, 'Racha')!;
    expect(card.winners.map((w) => w.name)).toEqual(['Diego', 'Marcos']);
  });
});

describe('readCardColors', () => {
  it('reads the site tokens the card uses from the style and trims them', () => {
    const style = { getPropertyValue: (name: string) => ` value-of${name} ` };
    expect(readCardColors(style)).toEqual({
      top: 'value-of--palette-forest-700',
      bottom: 'value-of--palette-forest-950',
      accent: 'value-of--color-home-accent',
      text: 'value-of--palette-neutral-0',
      subtle: 'value-of--palette-green-50',
    });
  });
});

describe('describeCard', () => {
  it('states the same facts as the picture', () => {
    expect(describeCard(buildCard(round(), players, 'Racha')!)).toBe(
      'Craque da semana, rodada 12 da Racha: Diego, nota 9,0, 3 gols · 0 assist..'
    );
  });

  it('leaves the stats out when none were recorded', () => {
    const card = buildCard(
      round({ scores: [{ playerId: 'p1', valueTenths: 85, goals: null, assists: null }] }),
      players,
      'Racha'
    )!;
    expect(describeCard(card)).toBe('Craque da semana, rodada 12 da Racha: Diego, nota 8,5.');
  });
});

describe('drawCard', () => {
  it('draws the title, the stats and the site address for one winner', () => {
    const { ctx, texts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(texts).toEqual([
      'D',
      'CRAQUE DA SEMANA · RODADA 12',
      'Diego',
      'Racha · 10/12/2026',
      'NOTA',
      '9,0',
      'GOLS',
      '3',
      'ASSIST.',
      '0',
      'futmeet.com',
    ]);
  });

  it('makes the grade the biggest thing on the card, in the stats stack under the title', () => {
    const { ctx, fonts, places } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    const px = (value: string) => Number(/(\d+)px/.exec(fonts[value]!)![1]);
    expect(px('9,0')).toBeGreaterThan(px('3') * 2);
    expect(px('9,0')).toBeGreaterThan(px('Diego') * 2);
    expect(places['9,0']!.y).toBeGreaterThan(places['Diego']!.y);
  });

  it('stacks each stat as a small label over a big number, left aligned', () => {
    const { ctx, aligns, places } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    ['NOTA', 'GOLS', 'ASSIST.'].forEach((label) => expect(aligns[label]).toBe('left'));
    expect(places['NOTA']!.y).toBeLessThan(places['9,0']!.y);
    expect(places['GOLS']!.y).toBeLessThan(places['3']!.y);
    expect(places['GOLS']!.x).toBe(places['3']!.x);
    expect(places['ASSIST.']!.x).toBeGreaterThan(places['GOLS']!.x);
  });

  it('paints with the colors it is given, never its own', () => {
    const { ctx, fills } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fills['CRAQUE DA SEMANA · RODADA 12']).toBe('accent');
    expect(fills['Diego']).toBe('text');
    expect(fills['9,0']).toBe('accent');
    expect(fills['3']).toBe('text');
    expect(fills['GOLS']).toBe('subtle');
    expect(fills['Racha · 10/12/2026']).toBe('subtle');
    expect(fills['futmeet.com']).toBe('accent');
    expect(fills['D']).toBe('subtle');
  });

  it('leaves a stat out when it was not recorded', () => {
    const { ctx, texts } = fakeContext();
    const one = round({ scores: [{ playerId: 'p1', valueTenths: 90, goals: 1, assists: null }] });
    drawCard(ctx, buildCard(one, players, 'Racha')!, null, colors);
    expect(texts).toContain('GOLS');
    expect(texts).toContain('1');
    expect(texts).not.toContain('ASSIST.');
    const none = round({
      scores: [{ playerId: 'p1', valueTenths: 90, goals: null, assists: null }],
    });
    const second = fakeContext();
    drawCard(second.ctx, buildCard(none, players, 'Racha')!, null, colors);
    expect(second.texts).toContain('9,0');
    expect(second.texts).not.toContain('GOLS');
  });

  it('cover-fits a photo over the whole card instead of the initial', () => {
    const { ctx, texts, images } = fakeContext();
    drawCard(
      ctx,
      buildCard(round(), players, 'Racha')!,
      {
        image: {} as CanvasImageSource,
        width: 800,
        height: 400,
      },
      colors
    );
    expect(texts).not.toContain('D');
    // Scale = max(1080 / 800, 1350 / 400) = 3.375 -> 2700 x 1350, centred on the card.
    expect(images).toHaveLength(1);
    [-810, 0, 2700, 1350].forEach((value, i) => expect(images[0]![i]).toBeCloseTo(value, 5));
  });

  it('lists each tied winner on a line with their own stats', () => {
    const { ctx, texts } = fakeContext();
    const tied = round({
      scores: [
        { playerId: 'p1', valueTenths: 90, goals: 2, assists: null },
        { playerId: 'p2', valueTenths: 90, goals: null, assists: null },
      ],
      bestOfWeek: { playerIds: ['p1', 'p2'], valueTenths: 90 },
    });
    drawCard(ctx, buildCard(tied, players, 'Racha')!, null, colors);
    expect(texts).toContain('Diego e Marcos');
    expect(texts).toContain('9,0');
    expect(texts).toContain('Diego · 2 gols');
    expect(texts).toContain('Marcos');
  });

  it('shrinks a long name until it fits the card width', () => {
    const name = 'Fulano de Tal da Silva Sauro Junior';
    const { ctx, fonts } = fakeContext();
    const long = buildCard(round(), [{ id: 'p1', name }, ...players.slice(1)], 'Racha')!;
    drawCard(ctx, long, null, colors);
    const size = Number(/(\d+)px/.exec(fonts[name]!)![1]);
    // 35 characters at 30px is 1050px, wider than the 936px the name may use, so the size must drop.
    expect(size).toBeLessThan(84);
    expect(size).toBeGreaterThanOrEqual(28);
  });

  it('keeps the full size for a short name', () => {
    const { ctx, fonts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fonts['Diego']).toContain('84px');
    expect(fonts['9,0']).toContain('190px');
  });

  it('sizes the card for Instagram portrait', () => {
    expect([CARD_WIDTH, CARD_HEIGHT]).toEqual([1080, 1350]);
  });
});
