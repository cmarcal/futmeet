import type { LeagueHistoryRound } from '@futmeet/shared/types';
import { formatTenths, joinNames } from './leagueScores';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

/** Instagram covers about this much at the top (profile, progress bar) and the bottom (reply bar) of a story. */
const SAFE_TOP = 270;
const SAFE_BOTTOM = 340;
const CONTENT_BOTTOM = CARD_HEIGHT - SAFE_BOTTOM;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MAX_TIED_LINES = 4;

/** The address printed on every card, so whoever sees it on Instagram knows where to go. */
export const SITE_ADDRESS = 'futmeet.com';

/** The card's colors, read from the design tokens so the canvas uses the same palette as the CSS. */
export interface CardColors {
  top: string;
  bottom: string;
  accent: string;
  text: string;
  subtle: string;
}

// The card is drawn on a canvas, so it reads the site's own tokens at draw time: the forest greens for the
// background, the home screen's lime for the ring and the grade.
const TOKENS: Record<keyof CardColors, string> = {
  top: '--palette-forest-700',
  bottom: '--palette-forest-950',
  accent: '--color-home-accent',
  text: '--palette-neutral-0',
  subtle: '--palette-green-50',
};

/** Reads the card tokens from a computed style, for example `getComputedStyle(document.documentElement)`. */
export const readCardColors = (style: Pick<CSSStyleDeclaration, 'getPropertyValue'>): CardColors =>
  Object.fromEntries(
    Object.entries(TOKENS).map(([key, name]) => [key, style.getPropertyValue(name).trim()])
  ) as unknown as CardColors;

export interface CardWinner {
  name: string;
  valueTenths: number;
  goals: number | null;
  assists: number | null;
}

/** Everything the card shows. Built from data the page already has; nothing here is stored or uploaded. */
export interface CardData {
  leagueName: string;
  roundNumber: number;
  /** dd/mm/yyyy, from the round's creation date. */
  date: string;
  /** Every player tied at the best grade, in roster order. */
  winners: CardWinner[];
}

export const formatCardDate = (iso: string): string => {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
};

/**
 * The card of a round's player of the week, or null when the round has no grades. A tie at the best grade puts
 * every tied player on the same card. Players the roster no longer knows are left out.
 */
export const buildCard = (
  round: LeagueHistoryRound,
  players: readonly { id: string; name: string }[],
  leagueName: string
): CardData | null => {
  if (!round.bestOfWeek) return null;
  const nameOf = (playerId: string) => players.find((player) => player.id === playerId)?.name;
  const winners = round.bestOfWeek.playerIds.flatMap((playerId) => {
    const name = nameOf(playerId);
    const score = round.scores.find((item) => item.playerId === playerId);
    if (!name || !score) return [];
    return [{ name, valueTenths: score.valueTenths, goals: score.goals, assists: score.assists }];
  });
  if (winners.length === 0) return null;
  return {
    leagueName,
    roundNumber: round.number,
    date: formatCardDate(round.createdAt),
    winners,
  };
};

const statText = (winner: CardWinner): string => {
  const parts: string[] = [];
  if (winner.goals !== null) parts.push(`${winner.goals} ${winner.goals === 1 ? 'gol' : 'gols'}`);
  if (winner.assists !== null) parts.push(`${winner.assists} assist.`);
  return parts.join(' · ');
};

/** What a screen reader hears for the card: the same facts the picture shows. */
export const describeCard = (card: CardData): string => {
  const winners = card.winners.map((winner) => {
    const stats = statText(winner);
    return `${winner.name}, nota ${formatTenths(winner.valueTenths)}${stats ? `, ${stats}` : ''}`;
  });
  return `Craque da semana, rodada ${card.roundNumber} da ${card.leagueName}: ${winners.join('; ')}.`;
};

/** The drawing calls the card needs, so a test can pass a recording fake instead of a real canvas. */
export type CardContext = Pick<
  CanvasRenderingContext2D,
  'fillRect' | 'fillText' | 'drawImage' | 'measureText' | 'createLinearGradient'
> & {
  fillStyle: CanvasRenderingContext2D['fillStyle'];
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

export interface CardPhoto {
  image: CanvasImageSource;
  width: number;
  height: number;
}

interface TextOptions {
  size: number;
  color: string;
  weight?: number;
  align?: CanvasTextAlign;
  x?: number;
}

const text = (ctx: CardContext, value: string, y: number, options: TextOptions) => {
  const { size, color, weight = 700, align = 'center', x = CARD_WIDTH / 2 } = options;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
};

/** The widest font size, down from `size`, at which `value` fits in `maxWidth`. */
const fitSize = (ctx: CardContext, value: string, size: number, maxWidth: number): number => {
  let current = size;
  while (current > 28) {
    ctx.font = `800 ${current}px ${FONT}`;
    if (ctx.measureText(value).width <= maxWidth) return current;
    current -= 4;
  }
  return current;
};

/** `#rrggbb` as `rgba(r, g, b, alpha)`; anything else is returned as is. Lets a token color fade out. */
const withAlpha = (color: string, alpha: number): string => {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const value = parseInt(match[1]!, 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
};

/** The photo fills the whole card (cover fit, cropped at the edges). Without one the first winner's initial is a faint backdrop. */
const INITIAL_SIZE = 560;

const drawPhoto = (
  ctx: CardContext,
  photo: CardPhoto | null,
  initial: string,
  colors: CardColors
) => {
  if (photo) {
    const scale = Math.max(CARD_WIDTH / photo.width, CARD_HEIGHT / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.drawImage(photo.image, (CARD_WIDTH - w) / 2, (CARD_HEIGHT - h) / 2, w, h);
    return;
  }
  // A capital letter sits about 0.36 of its size above the baseline, so this centers it on the card.
  text(ctx, initial, CARD_HEIGHT / 2 + INITIAL_SIZE * 0.36, {
    size: INITIAL_SIZE,
    color: withAlpha(colors.subtle, 0.2),
  });
};

/** A dark fade from `from` to `to` (in y), so the text stays readable on any photo. */
const drawFade = (ctx: CardContext, color: string, from: number, to: number, strength: number) => {
  const top = Math.min(from, to);
  const gradient = ctx.createLinearGradient(0, from, 0, to);
  gradient.addColorStop(0, withAlpha(color, strength));
  gradient.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, CARD_WIDTH, Math.abs(to - from));
};

const MARGIN = 72;
const RIGHT = CARD_WIDTH - MARGIN;
/** Distance between the left edges of the bottom stats, tight enough to read as one group. */
const STAT_STEP = 170;

/** A running-app stat: a small caps label over a big number, aligned left or right. */
const drawStat = (
  ctx: CardContext,
  label: string,
  value: string,
  place: { x: number; align: CanvasTextAlign; labelY: number; valueY: number },
  valueSize: number,
  valueColor: string,
  colors: CardColors
) => {
  const { x, align, labelY, valueY } = place;
  text(ctx, label, labelY, { size: 24, color: colors.subtle, weight: 700, align, x });
  text(ctx, value, valueY, { size: valueSize, color: valueColor, weight: 800, align, x });
};

/**
 * Draws the 1080x1920 (9:16) card for an Instagram story in the style of a running app's story: the photo fills it,
 * the title and the name sit small at the top left and the grade, the star of the card, big in the accent color, at
 * the top right, both below the area Instagram covers at the top. Goals and assists are a tight pair of label-over-number stats at the bottom left,
 * above the reply bar, and the site address is at the bottom right. Without a
 * photo the first winner's initial is a faint backdrop.
 */
export const drawCard = (
  ctx: CardContext,
  card: CardData,
  photo: CardPhoto | null,
  colors: CardColors
): void => {
  const gradient = ctx.createLinearGradient(0, 0, 0, CARD_HEIGHT);
  gradient.addColorStop(0, colors.top);
  gradient.addColorStop(1, colors.bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.textBaseline = 'alphabetic';

  drawPhoto(ctx, photo, card.winners[0]!.name.charAt(0).toUpperCase(), colors);
  drawFade(ctx, colors.bottom, 0, 760, 0.75);
  drawFade(ctx, colors.bottom, CARD_HEIGHT, 1180, 0.95);

  const grade = formatTenths(card.winners[0]!.valueTenths);
  const gradeSize = 170;
  ctx.font = `800 ${gradeSize}px ${FONT}`;
  const nameWidth = RIGHT - MARGIN - ctx.measureText(grade).width - 48;

  const left = { align: 'left' as const, x: MARGIN };
  const names = joinNames(card.winners.map((winner) => winner.name));
  text(ctx, `CRAQUE DA SEMANA · RODADA ${card.roundNumber}`, SAFE_TOP + 40, {
    size: 28,
    color: colors.accent,
    weight: 800,
    ...left,
  });
  text(ctx, names, SAFE_TOP + 124, {
    size: fitSize(ctx, names, 84, nameWidth),
    color: colors.text,
    weight: 800,
    ...left,
  });
  text(ctx, `${card.leagueName} · ${card.date}`, SAFE_TOP + 176, {
    size: 30,
    color: colors.subtle,
    weight: 600,
    ...left,
  });

  drawStat(
    ctx,
    'NOTA',
    grade,
    { x: RIGHT, align: 'right', labelY: SAFE_TOP + 40, valueY: SAFE_TOP + 190 },
    gradeSize,
    colors.accent,
    colors
  );

  if (card.winners.length === 1) {
    const winner = card.winners[0]!;
    let x = MARGIN;
    if (winner.goals !== null) {
      drawStat(
        ctx,
        'GOLS',
        String(winner.goals),
        { x, align: 'left', labelY: CONTENT_BOTTOM - 72, valueY: CONTENT_BOTTOM },
        72,
        colors.text,
        colors
      );
      x += STAT_STEP;
    }
    if (winner.assists !== null) {
      drawStat(
        ctx,
        'ASSIST.',
        String(winner.assists),
        { x, align: 'left', labelY: CONTENT_BOTTOM - 72, valueY: CONTENT_BOTTOM },
        72,
        colors.text,
        colors
      );
    }
  } else {
    card.winners.slice(0, MAX_TIED_LINES).forEach((winner, index) => {
      const stats = statText(winner);
      text(
        ctx,
        stats ? `${winner.name} · ${stats}` : winner.name,
        CONTENT_BOTTOM - 120 + index * 40,
        {
          size: 28,
          color: colors.text,
          weight: 600,
          ...left,
        }
      );
    });
  }

  text(ctx, SITE_ADDRESS, CONTENT_BOTTOM, {
    size: 38,
    color: colors.accent,
    weight: 800,
    align: 'right',
    x: RIGHT,
  });
};
