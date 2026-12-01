import { getTeamSizes } from '@futmeet/shared/utils';

export interface TeamSplit {
  summary: string;
  ready: boolean;
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * The sentence under the stepper. Given `playersPerTeam` it describes the draw the server makes: full
 * teams one after another and the rest in the last one (16 players, 6 per team: 2 teams of 6 and 1 of 4).
 */
export const describeTeamSplit = (
  playerCount: number,
  teamCount: number,
  playersPerTeam?: number
): TeamSplit => {
  const players = `${playerCount} ${plural(playerCount, 'jogador', 'jogadores')}`;
  const teams = `${teamCount} times`;

  if (playerCount < teamCount) {
    const missing = teamCount - playerCount;
    return {
      summary: `${players}, ${teams}: faltam ${missing} ${plural(missing, 'jogador', 'jogadores')} para sortear`,
      ready: false,
    };
  }

  const sizes = getTeamSizes(playerCount, teamCount, playersPerTeam);
  const large = Math.max(...sizes);
  const small = Math.min(...sizes);
  if (large === small) {
    return { summary: `${players}, ${teams} de ${large}`, ready: true };
  }

  const largeCount = sizes.filter((s) => s === large).length;
  const smallCount = teamCount - largeCount;
  return {
    summary: `${players}, ${teams}: ${largeCount} ${plural(largeCount, 'time', 'times')} de ${large} e ${smallCount} de ${small}`,
    ready: true,
  };
};

export const DEFAULT_PLAYERS_PER_TEAM = 6;
export const MIN_PLAYERS_PER_TEAM = 1;
export const MAX_PLAYERS_PER_TEAM = 15;
// Same limits the API enforces for `teamCount` (see `@futmeet/shared` schemas).
export const MIN_TEAM_COUNT = 2;
export const MAX_TEAM_COUNT = 10;

/** Teams needed so that no team has more than `playersPerTeam` players, within the API limits. */
export const deriveTeamCount = (playerCount: number, playersPerTeam: number): number => {
  const perTeam = Math.max(MIN_PLAYERS_PER_TEAM, Math.floor(playersPerTeam));
  const needed = Math.ceil(Math.max(0, playerCount) / perTeam);
  return Math.min(MAX_TEAM_COUNT, Math.max(MIN_TEAM_COUNT, needed));
};
