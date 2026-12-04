import type { Player, Team } from '../types/index.js';
import { PLAYER_ROLES } from '../types/index.js';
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
 * 3. The other players are grouped by role (defender, midfielder, attacker; goalkeepers are skipped), each group is shuffled and
 *    every player goes to the team with room that holds the fewest players of that role, ties broken
 *    by the team with the most places left, then at random. The priority players of the first two
 *    teams count toward that balance. Players with no role are shuffled and take the places that are
 *    left, from Time 1 onwards.
 *
 * Goalkeepers are never placed: they are dropped before the team sizes are worked out, so the sizes, the
 * priority rule and the role balance only see the outfield players. They are not in the returned teams.
 *
 * Every call gives a new split of the first two teams unless `random` is fixed.
 */
export const sortTeams = (
  allPlayers: Player[],
  teamCount: number,
  playersPerTeam?: number,
  random: () => number = secureRandom
): Team[] => {
  if (teamCount < 2) {
    return [];
  }

  const teams: Team[] = createEmptyTeams(teamCount);
  const players = allPlayers.filter((p) => p.role !== GOALKEEPER);

  if (players.length === 0) {
    return teams;
  }

  const open = getTeamSizes(players.length, teamCount, playersPerTeam);
  const roleCounts = teams.map(() => new Map<string, number>());
  const priorityCounts = teams.map(() => 0);
  const place = (teamIndex: number, player: Player): void => {
    teams[teamIndex].players.push(player);
    open[teamIndex] -= 1;
    const key = player.role ?? NO_ROLE;
    roleCounts[teamIndex].set(key, (roleCounts[teamIndex].get(key) ?? 0) + 1);
    if (player.priority) priorityCounts[teamIndex] += 1;
  };

  /**
   * The team among `candidates` with room and the fewest players of the role. Ties go to the lowest
   * `tieBreak`, then to the team with the most places left (so a bigger team is not starved of a
   * role), then to a random one.
   */
  const leastFilled = (player: Player, candidates: number[], tieBreak: number[]): number => {
    const key = player.role ?? NO_ROLE;
    const withRoom = candidates.filter((i) => open[i] > 0);
    const score = (i: number): number[] => [roleCounts[i].get(key) ?? 0, tieBreak[i], -open[i]];
    const best = withRoom.reduce(
      (min, i) => (compare(score(i), score(min)) < 0 ? i : min),
      withRoom[0]
    );
    const tied = withRoom.filter((i) => compare(score(i), score(best)) === 0);
    return tied[Math.floor(random() * tied.length)];
  };

  const priority = players.filter((p) => p.priority);
  const firstMatchPlaces = open[0] + open[1];
  const firstMatch = byRole(shuffle(priority.slice(0, firstMatchPlaces), random));
  const overflow = priority.slice(firstMatchPlaces);
  const regular = players.filter((p) => !p.priority);

  for (const player of firstMatch) {
    place(leastFilled(player, [0, 1], priorityCounts), player);
  }

  for (const player of overflow) {
    place(firstOpenTeam(open, FIRST_MATCH_TEAMS), player);
  }

  const noTieBreak = teams.map(() => 0);
  const everyTeam = teams.map((_, i) => i);
  for (const player of byRole(shuffle(regular, random))) {
    if (player.role) {
      place(leastFilled(player, everyTeam, noTieBreak), player);
    } else {
      place(firstOpenTeam(open, 0), player);
    }
  }

  return teams;
};

const NO_ROLE = 'none';
const GOALKEEPER = 'goalkeeper';

const compare = (a: number[], b: number[]): number => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
};

/** Stable grouping: defenders, midfielders, attackers, then players with no role. */
const byRole = (players: Player[]): Player[] => [
  ...PLAYER_ROLES.flatMap((role) => players.filter((p) => p.role === role)),
  ...players.filter((p) => !p.role),
];

const firstOpenTeam = (open: number[], from: number): number =>
  open.findIndex((n, i) => i >= from && n > 0);

const createEmptyTeams = (teamCount: number): Team[] =>
  Array.from({ length: teamCount }, (_, i) => ({
    id: generatePlayerId(),
    name: `Time ${i + 1}`,
    players: [],
  }));
