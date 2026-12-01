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

/** The first match is played by the first two teams, so those two share the priority players. */
const FIRST_MATCH_TEAMS = 2;

/**
 * Places the players so that each team keeps the size from `getTeamSizes`:
 *
 * 1. The priority players take the places of the first two teams (the first match) in list order: when
 *    there are more of them than those places, the ones higher in the list get in. Those chosen are
 *    shuffled and dealt alternately to the two teams, starting with a random one, so the two teams get
 *    the same number of them, give or take one.
 * 2. The priority players that do not fit go to Time 3, then Time 4, and so on, each filled before the
 *    next, in list order.
 * 3. The other players are shuffled and take the places that are left, from Time 1 onwards.
 *
 * Every call gives a new split of the first two teams unless `random` is fixed.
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

  const open = getTeamSizes(players.length, teamCount, playersPerTeam);
  const place = (teamIndex: number, player: Player): void => {
    teams[teamIndex].players.push(player);
    open[teamIndex] -= 1;
  };

  const priority = players.filter((p) => p.priority);
  const firstMatchPlaces = open[0] + open[1];
  const firstMatch = shuffle(priority.slice(0, firstMatchPlaces), random);
  const overflow = priority.slice(firstMatchPlaces);
  const regular = shuffle(
    players.filter((p) => !p.priority),
    random
  );

  let turn = Math.floor(random() * FIRST_MATCH_TEAMS);
  for (const player of firstMatch) {
    const target = open[turn] > 0 ? turn : 1 - turn;
    place(target, player);
    turn = 1 - target;
  }

  for (const player of overflow) {
    place(firstOpenTeam(open, FIRST_MATCH_TEAMS), player);
  }
  for (const player of regular) {
    place(firstOpenTeam(open, 0), player);
  }

  return teams;
};

const firstOpenTeam = (open: number[], from: number): number =>
  open.findIndex((n, i) => i >= from && n > 0);

const createEmptyTeams = (teamCount: number): Team[] =>
  Array.from({ length: teamCount }, (_, i) => ({
    id: generatePlayerId(),
    name: `Time ${i + 1}`,
    players: [],
  }));
