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
 * Shuffles the priority players and the other players separately, then deals them round-robin with the
 * priority players first, so that the starred ones spread over the teams. A team that has reached its
 * size (see `getTeamSizes`) is skipped. Every call gives a new result unless `random` is fixed.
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
  const priorityPlayers = shuffle(
    players.filter((p) => p.priority),
    random
  );
  const regularPlayers = shuffle(
    players.filter((p) => !p.priority),
    random
  );

  let cursor = 0;
  for (const player of [...priorityPlayers, ...regularPlayers]) {
    cursor = nextOpenTeam(teams, sizes, cursor);
    teams[cursor].players.push(player);
    cursor = (cursor + 1) % teams.length;
  }

  return teams;
};

const createEmptyTeams = (teamCount: number): Team[] =>
  Array.from({ length: teamCount }, (_, i) => ({
    id: generatePlayerId(),
    name: `Time ${i + 1}`,
    players: [],
  }));

const nextOpenTeam = (teams: Team[], sizes: number[], from: number): number => {
  for (let step = 0; step < teams.length; step++) {
    const index = (from + step) % teams.length;
    if (teams[index].players.length < sizes[index]) return index;
  }
  return from;
};
