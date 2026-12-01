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
 * Shuffles the priority players and the other players separately, then places them so that each team
 * keeps the size from `getTeamSizes`:
 *
 * 1. The priority players are dealt alternately to the first two teams (the first match), starting with
 *    a random one of them, so the two teams get the same number of them, give or take one.
 * 2. Priority players that do not fit in those two teams go to Time 3, then Time 4, and so on, each
 *    filled before the next.
 * 3. The other players take the places that are left, from Time 1 onwards.
 *
 * Every call gives a new result unless `random` is fixed.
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

  const priority = shuffle(
    players.filter((p) => p.priority),
    random
  );
  const regular = shuffle(
    players.filter((p) => !p.priority),
    random
  );

  let turn = Math.floor(random() * FIRST_MATCH_TEAMS);
  const overflow: Player[] = [];
  for (const player of priority) {
    const target = [turn, 1 - turn].find((index) => open[index] > 0);
    if (target === undefined) {
      overflow.push(player);
      continue;
    }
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
