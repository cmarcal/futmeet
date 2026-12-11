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

  it('stacks each stat as a small label over a big number', () => {
    const { ctx, places } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(places['NOTA']!.y).toBeLessThan(places['9,0']!.y);
    expect(places['GOLS']!.y).toBeLessThan(places['3']!.y);
    expect(places['GOLS']!.x).toBe(places['3']!.x);
    expect(places['ASSIST.']!.x).toBe(places['0']!.x);
  });

  it('stacks the title, name and grade at the left, below the area Instagram covers at the top', () => {
    const { ctx, aligns, places } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(aligns['9,0']).toBe('left');
    expect(aligns['NOTA']).toBe('left');
    expect(places['9,0']!.x).toBe(places['Diego']!.x);
    expect(places['CRAQUE DA SEMANA · RODADA 12']!.y).toBeGreaterThanOrEqual(270);
    expect(places['Diego']!.y).toBeGreaterThan(places['CRAQUE DA SEMANA · RODADA 12']!.y);
    expect(places['NOTA']!.y).toBeGreaterThan(places['Diego']!.y);
    expect(places['9,0']!.y).toBeGreaterThan(places['NOTA']!.y);
  });

  it('keeps goals and assists close together at the bottom left, with the site address on their row', () => {
    const { ctx, aligns, places } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(aligns['GOLS']).toBe('left');
    expect(places['ASSIST.']!.x - places['GOLS']!.x).toBeLessThanOrEqual(200);
    expect(places['3']!.y).toBeGreaterThan(CARD_HEIGHT * 0.7);
    expect(places['3']!.y).toBeLessThanOrEqual(CARD_HEIGHT - 340);
    expect(aligns['futmeet.com']).toBe('right');
    expect(places['futmeet.com']!.y).toBe(places['3']!.y);
  });

  it('gives the name the width between the margins', () => {
    // The fake measures 30px a character and the margins leave 936px (31 characters).
    const sizeOf = (name: string) => {
      const { ctx, fonts } = fakeContext();
      const card = buildCard(round(), [{ id: 'p1', name }, ...players.slice(1)], 'Racha')!;
      drawCard(ctx, card, null, colors);
      return Number(/(\d+)px/.exec(fonts[name]!)![1]);
    };
    expect(sizeOf('N'.repeat(31))).toBe(84);
    expect(sizeOf('N'.repeat(32))).toBeLessThan(84);
  });

  it('centers the initial on the card when there is no photo', () => {
    const { ctx, places, fonts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fonts['D']).toContain('560px');
    expect(places['D']!.x).toBe(CARD_WIDTH / 2);
    // A capital letter spans from the baseline up about 0.72 of its size: its middle is the card middle.
    expect(places['D']!.y - 560 * 0.36).toBeCloseTo(CARD_HEIGHT / 2, 0);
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
    // Scale = max(1080 / 800, 1920 / 400) = 4.8 -> 3840 x 1920, centred on the card.
    expect(images).toHaveLength(1);
    [-1380, 0, 3840, 1920].forEach((value, i) => expect(images[0]![i]).toBeCloseTo(value, 5));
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
    // 35 characters at 30px is 1050px, wider than the room the name may use, so the size must drop.
    expect(size).toBeLessThan(84);
    expect(size).toBeGreaterThanOrEqual(28);
  });

  it('keeps the full size for a short name', () => {
    const { ctx, fonts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fonts['Diego']).toContain('84px');
    expect(fonts['9,0']).toContain('190px');
  });

  it('sizes the card for an Instagram story (9:16)', () => {
    expect([CARD_WIDTH, CARD_HEIGHT]).toEqual([1080, 1920]);
  });
});
