import type { Player, Team } from '../types';

const PRIORITY_MARK = '⭐';

/**
 * Shared result format, one block per team, blocks separated by a blank line:
 *
 *   *Time 1* (3)
 *   1. Carla ⭐
 *   2. Ana
 *   3. Bia
 *
 * The asterisks make the team name bold in WhatsApp. A star follows priority players.
 * No line has trailing spaces.
 */
export const formatResultText = (teams: Team[]): string =>
  teams
    .map((team) => {
      const lines = team.players.map(
        (player, index) =>
          `${index + 1}. ${player.name}${player.priority ? ` ${PRIORITY_MARK}` : ''}`
      );
      return [`*${team.name}* (${team.players.length})`, ...lines].join('\n');
    })
    .join('\n\n');

export const buildWhatsAppUrl = (text: string): string =>
  `https://wa.me/?text=${encodeURIComponent(text)}`;

/** Waiting room invite: the one text that both the Copiar and the WhatsApp buttons send. */
export const formatWaitingRoomText = (players: Player[], url: string): string => {
  const lines: string[] = ['FutMeet - Sala de Espera', ''];
  if (players.length > 0) {
    players.forEach((player, index) => {
      lines.push(`${index + 1}. ${player.name}${player.priority ? ' (prioridade)' : ''}`);
    });
    const label = players.length === 1 ? 'confirmado' : 'confirmados';
    lines.push('', `${players.length} ${label}`, '');
  }
  lines.push('Adicione seu nome e confirme sua presença:', url);
  return lines.join('\n');
};
