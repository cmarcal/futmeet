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

const TOKENS: Record<keyof CardColors, string> = {
  top: '--color-card-top',
  bottom: '--color-card-bottom',
  accent: '--color-card-accent',
  text: '--color-card-text',
  subtle: '--color-card-subtle',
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
  /** The round's top scorers (most goals, at least one), or []. */
  topScorers: string[];
  /** The round's top assisters (most assists, at least one), or []. */
  topAssisters: string[];
}

export const formatCardDate = (iso: string): string => {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
};

const leaders = (
  round: LeagueHistoryRound,
  pick: (score: LeagueHistoryRound['scores'][number]) => number | null,
  nameOf: (playerId: string) => string | undefined
): string[] => {
  const counts = round.scores.map((score) => ({ id: score.playerId, count: pick(score) ?? 0 }));
  const best = Math.max(0, ...counts.map((entry) => entry.count));
  if (best === 0) return [];
  return counts
    .filter((entry) => entry.count === best)
    .map((entry) => nameOf(entry.id))
    .filter((name): name is string => name !== undefined);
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
    topScorers: leaders(round, (score) => score.goals, nameOf),
    topAssisters: leaders(round, (score) => score.assists, nameOf),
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

/** The extras line under the stats: only what was recorded. */
const extrasLine = (card: CardData): string => {
  const parts: string[] = [];
  if (card.topScorers.length > 0) parts.push(`Artilheiro: ${joinNames(card.topScorers)}`);
  if (card.topAssisters.length > 0) parts.push(`Garçom: ${joinNames(card.topAssisters)}`);
  return parts.join(' · ');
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

const drawPhoto = (
  ctx: CardContext,
  photo: CardPhoto | null,
  initial: string,
  colors: CardColors
) => {
  const cx = CARD_WIDTH / 2;
  const cy = 450;
  const radius = 220;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();
  if (photo) {
    // Cover fit: the photo fills the circle, cropped at the edges.
    const scale = Math.max((radius * 2) / photo.width, (radius * 2) / photo.height);
    const w = photo.width * scale;
    const h = photo.height * scale;
    ctx.drawImage(photo.image, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.fillStyle = colors.top;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.textBaseline = 'middle';
    text(ctx, initial, cy, 220, colors.subtle);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 12;
  ctx.stroke();
};

/** Draws the 1080x1350 card. The photo is optional; without one the first winner's initial fills the circle. */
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

  text(ctx, `CRAQUE DA SEMANA · RODADA ${card.roundNumber}`, 110, 42, colors.accent);
  drawPhoto(ctx, photo, card.winners[0]!.name.charAt(0).toUpperCase(), colors);

  const names = joinNames(card.winners.map((winner) => winner.name));
  const size = fitSize(ctx, names, 96, CARD_WIDTH - 120);
  text(ctx, names, 790, size, colors.text, 800);

  if (card.winners.length === 1) {
    const winner = card.winners[0]!;
    text(ctx, formatTenths(winner.valueTenths), 960, 150, colors.accent, 800);
    const stats = statText(winner);
    if (stats) text(ctx, stats, 1040, 54, colors.text);
  } else {
    text(ctx, formatTenths(card.winners[0]!.valueTenths), 940, 130, colors.accent, 800);
    card.winners.slice(0, MAX_TIED_LINES).forEach((winner, index) => {
      const stats = statText(winner);
      text(
        ctx,
        stats ? `${winner.name} · ${stats}` : winner.name,
        1000 + index * 48,
        36,
        colors.text,
        600
      );
    });
  }

  const extras = extrasLine(card);
  if (extras) text(ctx, extras, 1210, 34, colors.subtle, 600);
  text(ctx, `${card.leagueName} · ${card.date} · FutMeet`, 1290, 30, colors.subtle, 600);
};
