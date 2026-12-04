import type { RoomDetails } from '@futmeet/shared/types';
import { formatCost } from './formatDetails';

/** "2026-12-08" to "terça-feira, 8 de dezembro". The date has no time zone, so it is read as local. */
export const formatShortDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(year, month - 1, day));
};

export const formatWhen = (details: RoomDetails): string | null => {
  const text = [details.date ? formatShortDate(details.date) : null, details.time]
    .filter(Boolean)
    .join(', ');
  return text || null;
};

export const formatPlace = (details: RoomDetails): string | null => {
  const text = [details.placeName, details.mapUrl].filter(Boolean).join(' · ');
  return text || null;
};

/** Only the filled lines, in the order when, place, cost, vagas. The vagas line has no live count, which would go stale. */
export const formatInviteDetailLines = (details: RoomDetails): string[] => {
  const when = formatWhen(details);
  const place = formatPlace(details);
  const lines: string[] = [];
  if (when) lines.push(`⚽ ${when}`);
  if (place) lines.push(`📍 ${place}`);
  if (details.costPerPlayerCents !== null)
    lines.push(`💰 ${formatCost(details.costPerPlayerCents)}`);
  if (details.maxPlayers !== null) lines.push(`👥 ${details.maxPlayers} vagas`);
  return lines;
};

/** Header for the teams message. The cost is left out on purpose. */
export const formatTeamsHeader = (details: RoomDetails): string | null => {
  const when = formatWhen(details);
  const place = formatPlace(details);
  if (!when && !place) return null;
  const head = when ? `⚽ Times de ${when}` : '⚽ Times';
  return place ? `${head} · ${place}` : head;
};
