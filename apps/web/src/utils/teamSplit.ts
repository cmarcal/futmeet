/**
 * How many players each team gets. Mirrors the sorter in `@futmeet/shared`, which deals players
 * round-robin: the first `players % teams` teams get one extra player.
 */
export const getTeamSizes = (playerCount: number, teamCount: number): number[] => {
  if (teamCount < 2) return [];
  const base = Math.floor(playerCount / teamCount);
  const extra = playerCount % teamCount;
  return Array.from({ length: teamCount }, (_, i) => (i < extra ? base + 1 : base));
};

export interface TeamSplit {
  summary: string;
  ready: boolean;
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const describeTeamSplit = (playerCount: number, teamCount: number): TeamSplit => {
  const players = `${playerCount} ${plural(playerCount, 'jogador', 'jogadores')}`;
  const teams = `${teamCount} times`;

  if (playerCount < teamCount) {
    const missing = teamCount - playerCount;
    return {
      summary: `${players}, ${teams}: faltam ${missing} ${plural(missing, 'jogador', 'jogadores')} para sortear`,
      ready: false,
    };
  }

  const sizes = getTeamSizes(playerCount, teamCount);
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
