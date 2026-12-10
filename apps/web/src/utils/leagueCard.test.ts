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
    fillText: (value: string) => {
      texts.push(value);
      fonts[value] = ctx.font;
      fills[value] = ctx.fillStyle;
    },
    drawImage: (_img: unknown, ...rest: number[]) => images.push(rest),
    // Each character is 30px wide, so long names force the font size down.
    measureText: (value: string) => ({ width: value.length * 30 }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  };
  return { ctx: ctx as unknown as CardContext, texts, fonts, fills, calls, images };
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

  it('builds the winner with the round stats and the top scorer and assister', () => {
    expect(buildCard(round(), players, 'Racha')).toEqual({
      leagueName: 'Racha',
      roundNumber: 12,
      date: '10/12/2026',
      winners: [{ name: 'Diego', valueTenths: 90, goals: 3, assists: 0 }],
      topScorers: ['Diego'],
      topAssisters: ['Marcos'],
    });
  });

  it('puts every tied player on the card and every tied scorer in the extras', () => {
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
    expect(card.topScorers).toEqual(['Diego', 'Marcos']);
    expect(card.topAssisters).toEqual([]);
  });

  it('has no extras when nothing was recorded', () => {
    const none = round({
      scores: [{ playerId: 'p1', valueTenths: 90, goals: null, assists: null }],
    });
    const card = buildCard(none, players, 'Racha')!;
    expect(card.topScorers).toEqual([]);
    expect(card.topAssisters).toEqual([]);
  });
});

describe('readCardColors', () => {
  it('reads each card token from the style and trims it', () => {
    const style = { getPropertyValue: (name: string) => ` value-of${name} ` };
    expect(readCardColors(style)).toEqual({
      top: 'value-of--color-card-top',
      bottom: 'value-of--color-card-bottom',
      accent: 'value-of--color-card-accent',
      text: 'value-of--color-card-text',
      subtle: 'value-of--color-card-subtle',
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
  it('draws the title, name, grade, stats, extras and footer for one winner', () => {
    const { ctx, texts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(texts).toEqual([
      'CRAQUE DA SEMANA · RODADA 12',
      'D',
      'Diego',
      '9,0',
      '3 gols · 0 assist.',
      'Artilheiro: Diego · Garçom: Marcos',
      'Racha · 10/12/2026 · FutMeet',
    ]);
  });

  it('paints with the colors it is given, never its own', () => {
    const { ctx, fills } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fills['CRAQUE DA SEMANA · RODADA 12']).toBe('accent');
    expect(fills['Diego']).toBe('text');
    expect(fills['9,0']).toBe('accent');
    expect(fills['Artilheiro: Diego · Garçom: Marcos']).toBe('subtle');
    expect(fills['Racha · 10/12/2026 · FutMeet']).toBe('subtle');
    expect(fills['D']).toBe('subtle');
  });

  it('uses the singular for one goal', () => {
    const { ctx, texts } = fakeContext();
    const one = round({ scores: [{ playerId: 'p1', valueTenths: 90, goals: 1, assists: null }] });
    drawCard(ctx, buildCard(one, players, 'Racha')!, null, colors);
    expect(texts).toContain('1 gol');
  });

  it('cover-fits a photo into the circle instead of the initial', () => {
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
    // Scale = 440 / 400 = 1.1 -> 880 x 440, centred on (540, 450).
    expect(images).toHaveLength(1);
    [100, 230, 880, 440].forEach((value, i) => expect(images[0]![i]).toBeCloseTo(value, 5));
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
    // 35 characters at 30px is 1050px, wider than the 960px the name may use, so the size must drop.
    expect(size).toBeLessThan(96);
    expect(size).toBeGreaterThanOrEqual(28);
  });

  it('keeps the full size for a short name', () => {
    const { ctx, fonts } = fakeContext();
    drawCard(ctx, buildCard(round(), players, 'Racha')!, null, colors);
    expect(fonts['Diego']).toContain('96px');
  });

  it('sizes the card for Instagram portrait', () => {
    expect([CARD_WIDTH, CARD_HEIGHT]).toEqual([1080, 1350]);
  });
});
