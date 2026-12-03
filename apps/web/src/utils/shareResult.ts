import type { RoomDetails } from '@futmeet/shared/types';
import type { Player, Team } from '../types';
import { formatInviteDetailLines, formatTeamsHeader } from './shareDetails';
import { ROLE_META } from './roles';

/**
 * One numbered line. The tags go in one parenthesis: `1. Carlos (prioridade, DEF)`, `1. Carlos (DEF)`,
 * `1. Carlos (prioridade)`, or just `1. Carlos`. The teams text leaves priority out.
 */
const formatPlayerLine = (player: Player, index: number, showPriority: boolean): string => {
  const tags = [
    ...(showPriority && player.priority ? ['prioridade'] : []),
    ...(player.role ? [ROLE_META[player.role].short] : []),
  ];
  return `${index + 1}. ${player.name}${tags.length > 0 ? ` (${tags.join(', ')})` : ''}`;
};

/**
 * Shared result format, one block per team, blocks separated by a blank line:
 *
 *   ⚽ Times de terça-feira, 8 de dezembro, 19:00 · Quadra do Parque
 *
 *   *Time 1* (3)
 *   1. Carla (DEF)
 *   2. Ana
 *   3. Bia (ATA)
 *
 *   Resultado: https://...
 *
 * A player with a position gets its short tag after the name. The asterisks make the team name bold in WhatsApp. The header and the link are optional.
 * No line has trailing spaces.
 */
export const formatResultText = (
  teams: Team[],
  details?: RoomDetails,
  resultUrl?: string
): string => {
  const blocks = teams.map((team) => {
    const lines = team.players.map((player, index) => formatPlayerLine(player, index, false));
    return [`*${team.name}* (${team.players.length})`, ...lines].join('\n');
  });
  const header = details ? formatTeamsHeader(details) : null;
  if (header) blocks.unshift(header);
  if (resultUrl) blocks.push(`Resultado: ${resultUrl}`);
  return blocks.join('\n\n');
};

export const buildWhatsAppUrl = (text: string): string =>
  `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Waiting room invite: the one text that both the Copiar and the WhatsApp buttons send. */
export const formatWaitingRoomText = (
  players: Player[],
  url: string,
  details?: RoomDetails
): string => {
  const detailLines = details ? formatInviteDetailLines(details) : [];
  const lines: string[] = ['FutMeet - Sala de Espera', ...detailLines, ''];
  if (players.length > 0) {
    players.forEach((player, index) => {
      lines.push(formatPlayerLine(player, index, true));
    });
    const label = players.length === 1 ? 'confirmado' : 'confirmados';
    lines.push('', `${players.length} ${label}`, '');
  }
  lines.push('Adicione seu nome e confirme sua presença:', url);
  return lines.join('\n');
};
