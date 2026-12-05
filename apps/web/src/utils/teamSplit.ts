import { getTeamSizes } from '@futmeet/shared/utils';

export interface TeamSplit {
  total: string;
  detail: string;
  ready: boolean;
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/**
 * The two lines under the stepper. `total` is the player and team count. `detail` describes the draw the
 * server makes: full teams one after another and the rest in the last one (16 players, 6 per team: 2 teams
 * of 6 and 1 of 4), or how many players are missing before the draw can run.
 */
export const describeTeamSplit = (
  playerCount: number,
  teamCount: number,
  playersPerTeam?: number
): TeamSplit => {
  const total = `Total: ${playerCount} ${plural(playerCount, 'jogador', 'jogadores')} · ${teamCount} times`;

  if (playerCount < teamCount) {
    const missing = teamCount - playerCount;
    return {
      total,
      detail: `Faltam ${missing} ${plural(missing, 'jogador', 'jogadores')} para sortear`,
      ready: false,
    };
  }

  const sizes = getTeamSizes(playerCount, teamCount, playersPerTeam);
  const large = Math.max(...sizes);
  const small = Math.min(...sizes);
  if (large === small) {
    return { total, detail: `${teamCount} times de ${large}`, ready: true };
  }

  const largeCount = sizes.filter((s) => s === large).length;
  const smallCount = teamCount - largeCount;
  return {
    total,
    detail: `${largeCount} ${plural(largeCount, 'time', 'times')} de ${large} e ${smallCount} de ${small}`,
    ready: true,
  };
};

export const DEFAULT_PLAYERS_PER_TEAM = 6;
export const MIN_PLAYERS_PER_TEAM = 1;
export const MAX_PLAYERS_PER_TEAM = 15;
// Same limits the API enforces for `teamCount` (see `@futmeet/shared` schemas).
export const MIN_TEAM_COUNT = 2;
export const MAX_TEAM_COUNT = 10;

/**
 * The players-per-team default for a game. Half of the vagas, rounded down, when that is below
 * the usual 6 per team; otherwise (no vagas, or room for 6 per team) the usual 6.
 */
export const defaultPlayersPerTeam = (maxPlayers: number | null): number => {
  if (maxPlayers === null) return DEFAULT_PLAYERS_PER_TEAM;
  const half = Math.floor(maxPlayers / 2);
  if (half >= DEFAULT_PLAYERS_PER_TEAM) return DEFAULT_PLAYERS_PER_TEAM;
  return Math.max(MIN_PLAYERS_PER_TEAM, half);
};

/**
 * The most players a team can have: half of the vagas, rounded down, because a game needs at least 2
 * teams. At least 1 and never above the stepper maximum; the stepper maximum when there are no vagas.
 */
export const maxPlayersPerTeam = (maxPlayers: number | null): number => {
  if (maxPlayers === null) return MAX_PLAYERS_PER_TEAM;
  return Math.min(MAX_PLAYERS_PER_TEAM, Math.max(MIN_PLAYERS_PER_TEAM, Math.floor(maxPlayers / 2)));
};

/** Teams needed so that no team has more than `playersPerTeam` players, within the API limits. */
export const deriveTeamCount = (playerCount: number, playersPerTeam: number): number => {
  const perTeam = Math.max(MIN_PLAYERS_PER_TEAM, Math.floor(playersPerTeam));
  const needed = Math.ceil(Math.max(0, playerCount) / perTeam);
  return Math.min(MAX_TEAM_COUNT, Math.max(MIN_TEAM_COUNT, needed));
};

export interface CapacityChip {
  /** "n / vagas". */
  label: string;
  /** "k livres" while there is room, "Completo" at the limit, null over it. */
  free: string | null;
  full: boolean;
}

const describeFree = (left: number): string | null => {
  if (left > 0) return `${left} ${plural(left, 'livre', 'livres')}`;
  return left === 0 ? 'Completo' : null;
};

/** The chip for the game page. Null when the game has no vagas. */
export const describeCapacity = (
  playerCount: number,
  maxPlayers: number | null
): CapacityChip | null => {
  if (maxPlayers === null) return null;
  const left = maxPlayers - playerCount;
  return {
    label: `${playerCount} / ${maxPlayers}`,
    free: describeFree(left),
    full: left <= 0,
  };
};

export const capacityFullMessage = (name: string, maxPlayers: number): string =>
  `Vagas completas (${maxPlayers} / ${maxPlayers}). ${name} não foi adicionado.`;
