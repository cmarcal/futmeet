import { splitCost } from '@futmeet/shared/utils';
import type { RoomCost } from '../types';

const reaisFormat = (cents: number): Intl.NumberFormat =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

/** 12000 to "R$ 120", 1250 to "R$ 12,50". */
export const formatReais = (cents: number): string =>
  `R$ ${reaisFormat(cents).format(cents / 100)}`;

/** "2026-12-05" to "sábado, 5 de dezembro de 2026". The date has no time zone, so it is read as local. */
export const formatDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
};

const playersLabel = (count: number): string => `${count} ${count === 1 ? 'jogador' : 'jogadores'}`;

/**
 * Cost as plain information, with the value the host typed first and the other one derived from
 * the current player count, rounded up to the cent: "R$ 120 no total · R$ 12 por jogador (10
 * jogadores)". Without players only the typed value is shown.
 */
export const formatCost = (cost: RoomCost, playerCount: number): string => {
  const typed =
    cost.type === 'total'
      ? `${formatReais(cost.amountCents)} no total`
      : `${formatReais(cost.amountCents)} por jogador`;
  const split = splitCost(cost, playerCount);
  if (!split) return typed;

  const derived =
    cost.type === 'total'
      ? `${formatReais(split.perPlayerCents)} por jogador`
      : `${formatReais(split.totalCents)} no total`;
  return `${typed} · ${derived} (${playersLabel(playerCount)})`;
};
