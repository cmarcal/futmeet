import type { LeagueHistoryRound } from '@futmeet/shared/types';
import { formatTenths, joinNames } from './leagueScores';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const MAX_TIED_LINES = 4;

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
  | 'save'
  | 'restore'
  | 'beginPath'
  | 'arc'
  | 'clip'
  | 'fill'
  | 'stroke'
  | 'fillRect'
  | 'fillText'
  | 'drawImage'
  | 'measureText'
  | 'createLinearGradient'
> & {
  fillStyle: CanvasRenderingContext2D['fillStyle'];
  strokeStyle: CanvasRenderingContext2D['strokeStyle'];
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
};

export interface CardPhoto {
  image: CanvasImageSource;
  width: number;
  height: number;
}

const text = (
  ctx: CardContext,
  value: string,
  y: number,
  size: number,
  color: string,
  weight = 700
) => {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(value, CARD_WIDTH / 2, y);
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

const PHOTO_CX = CARD_WIDTH / 2;
const PHOTO_CY = 500;
const PHOTO_RADIUS = 340;

const drawPhoto = (
  ctx: CardContext,
  photo: CardPhoto | null,
  initial: string,
  colors: CardColors
) => {
  ctx.save();
  ctx.beginPath();
  ctx.arc(PHOTO_CX, PHOTO_CY, PHOTO_RADIUS, 0, Math.PI * 2);
  ctx.clip();
  if (photo) {
    // Cover fit: the photo fills the circle, cropped at the edges.
    const scale = Math.max((PHOTO_RADIUS * 2) / photo.width, (PHOTO_RADIUS * 2) / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.drawImage(photo.image, PHOTO_CX - w / 2, PHOTO_CY - h / 2, w, h);
  } else {
    ctx.fillStyle = colors.top;
    ctx.fillRect(
      PHOTO_CX - PHOTO_RADIUS,
      PHOTO_CY - PHOTO_RADIUS,
      PHOTO_RADIUS * 2,
      PHOTO_RADIUS * 2
    );
    ctx.textBaseline = 'middle';
    text(ctx, initial, PHOTO_CY, 320, colors.subtle);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(PHOTO_CX, PHOTO_CY, PHOTO_RADIUS, 0, Math.PI * 2);
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 10;
  ctx.stroke();
};

/**
 * Draws the 1080x1350 card: the photo is the focus, then the name, the grade in the accent color and one
 * small line of stats. Without a photo the first winner's initial fills the circle.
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
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  text(ctx, `CRAQUE DA SEMANA · RODADA ${card.roundNumber}`, 96, 32, colors.subtle, 600);
  drawPhoto(ctx, photo, card.winners[0]!.name.charAt(0).toUpperCase(), colors);

  const names = joinNames(card.winners.map((winner) => winner.name));
  const size = fitSize(ctx, names, 88, CARD_WIDTH - 120);
  text(ctx, names, 960, size, colors.text, 800);

  if (card.winners.length === 1) {
    const winner = card.winners[0]!;
    text(ctx, formatTenths(winner.valueTenths), 1110, 140, colors.accent, 800);
    const stats = statText(winner);
    if (stats) text(ctx, stats, 1175, 36, colors.subtle, 600);
  } else {
    text(ctx, formatTenths(card.winners[0]!.valueTenths), 1090, 120, colors.accent, 800);
    card.winners.slice(0, MAX_TIED_LINES).forEach((winner, index) => {
      const stats = statText(winner);
      text(
        ctx,
        stats ? `${winner.name} · ${stats}` : winner.name,
        1140 + index * 40,
        30,
        colors.subtle,
        600
      );
    });
  }

  text(ctx, `${card.leagueName} · ${card.date} · FutMeet`, 1305, 26, colors.subtle, 600);
};
