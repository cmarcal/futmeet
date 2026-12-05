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
 * Places the players so that each team keeps the size from `getTeamSizes`. The list order is one of the
 * rules: teams play in groups of two (Time 1 + Time 2, Time 3 + Time 4, ...; an odd last team is a group
 * of one) and a player never leaves the group the list order gives them.
 *
 * 1. The order is the priority players followed by the other outfield players, each in list order.
 * 2. Walking the groups, each takes as many players from that order as it has places.
 * 3. In the first group the priority players are shuffled and dealt alternately to the two teams,
 *    starting with a random one, so they get the same number of them, give or take one. In later groups
 *    the priority players that did not fit the first match go to the first team with room, in list order.
 * 4. The other players of the group are grouped by role (defender, midfielder, attacker), each role
 *    group is shuffled and every player goes to the team of the group with room that holds the fewest
 *    players of that role, ties broken by the team with the most places left, then at random. Players
 *    with no role are shuffled and take the places left in the group. A group of one team takes its
 *    players in list order.
 *
 * Goalkeepers are never placed: they are dropped before the team sizes are worked out. They are not in
 * the returned teams. `allPlayers` must be in list order.
 *
 * Every call gives a new split inside each group unless `random` is fixed.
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

  // The order of the list decides the group: priority players first, then the others, both in list order.
  const order = [...players.filter((p) => p.priority), ...players.filter((p) => !p.priority)];
  const noTieBreak = teams.map(() => 0);
  let taken = 0;

  for (let first = 0; first < teamCount; first += FIRST_MATCH_TEAMS) {
    const group = teams.map((_, i) => i).slice(first, first + FIRST_MATCH_TEAMS);
    const places = group.reduce((sum, i) => sum + open[i], 0);
    const members = order.slice(taken, taken + places);
    taken += places;

    if (group.length === 1) {
      for (const player of members) place(first, player);
      continue;
    }

    const stars = members.filter((p) => p.priority);
    const others = members.filter((p) => !p.priority);

    if (first === 0) {
      for (const player of byRole(shuffle(stars, random))) {
        place(leastFilled(player, group, priorityCounts), player);
      }
    } else {
      // Priority players that did not fit the first match: Time 3, then Time 4, each filled before the next.
      for (const player of stars) place(firstOpenTeam(open, first), player);
    }

    for (const player of byRole(shuffle(others, random))) {
      if (player.role) {
        place(leastFilled(player, group, noTieBreak), player);
      } else {
        place(firstOpenTeam(open, first), player);
      }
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
