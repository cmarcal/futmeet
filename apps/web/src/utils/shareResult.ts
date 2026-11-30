import type { Team } from '../types';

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
