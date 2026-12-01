import type { Player, Team } from '../types/index.js';
import { generatePlayerId } from './playerId.js';
import { getTeamSizes } from './teamSizes.js';

const secureRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;

/** Fisher-Yates shuffle into a new array. `random` returns a number in [0, 1). */
const shuffle = <T>(items: T[], random: () => number): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
};

/**
 * Shuffles the priority players and the other players separately, puts the priority players first, and
 * fills the teams in order, Time 1 first, each to its size (see `getTeamSizes`). Priority players
 * therefore take the first teams, and the others take the places left after them. Every call gives a
 * new result unless `random` is fixed.
 */
export const sortTeams = (
  players: Player[],
  teamCount: number,
  playersPerTeam?: number,
  random: () => number = secureRandom
): Team[] => {
  if (teamCount < 2) {
    return [];
  }

  const teams: Team[] = createEmptyTeams(teamCount);

  if (players.length === 0) {
    return teams;
  }

  const sizes = getTeamSizes(players.length, teamCount, playersPerTeam);
  const ordered = [
    ...shuffle(
      players.filter((p) => p.priority),
      random
    ),
    ...shuffle(
      players.filter((p) => !p.priority),
      random
    ),
  ];

  let next = 0;
  teams.forEach((team, i) => {
    team.players.push(...ordered.slice(next, next + sizes[i]));
    next += sizes[i];
  });

  return teams;
};

const createEmptyTeams = (teamCount: number): Team[] =>
  Array.from({ length: teamCount }, (_, i) => ({
    id: generatePlayerId(),
    name: `Time ${i + 1}`,
    players: [],
  }));
