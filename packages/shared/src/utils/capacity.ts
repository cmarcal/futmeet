/**
 * Splits players in arrival order into those who fit in `maxPlayers` spots and those who wait.
 * `null` means no limit, so everyone is confirmed. Nothing is stored: removing a player moves the
 * first waiting one up on the next call.
 */
export const splitByCapacity = <T>(
  players: readonly T[],
  maxPlayers: number | null
): { confirmed: T[]; waiting: T[] } => {
  if (maxPlayers === null) {
    return { confirmed: [...players], waiting: [] };
  }
  return { confirmed: players.slice(0, maxPlayers), waiting: players.slice(maxPlayers) };
};
