/**
 * How many players each team gets.
 *
 * With `playersPerTeam`, teams fill one after another: every team gets `playersPerTeam` players until
 * the players run out, and the last team gets the rest (16 players, 6 per team: 6, 6 and 4). That
 * only applies when it needs exactly `teamCount` teams, so a stale or too small team count never
 * leaves a team empty. Otherwise the players are split as evenly as possible, the first
 * `players % teams` teams getting one extra.
 */
export const getTeamSizes = (
  playerCount: number,
  teamCount: number,
  playersPerTeam?: number
): number[] => {
  if (teamCount < 2) {
    return [];
  }

  const perTeam = playersPerTeam === undefined ? 0 : Math.floor(playersPerTeam);
  if (perTeam >= 1 && Math.ceil(playerCount / perTeam) === teamCount) {
    return Array.from({ length: teamCount }, (_, i) =>
      Math.min(perTeam, Math.max(0, playerCount - i * perTeam))
    );
  }

  const base = Math.floor(playerCount / teamCount);
  const extra = playerCount % teamCount;
  return Array.from({ length: teamCount }, (_, i) => (i < extra ? base + 1 : base));
};
