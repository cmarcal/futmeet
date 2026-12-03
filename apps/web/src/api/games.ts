import { request } from './client';
import type { Game, Player, PlayerRole } from '../types';

const base = (gameId: string) => `/games/${gameId}`;

export const createGame = async (): Promise<string> => {
  const { gameId } = await request<{ gameId: string }>('/games', { method: 'POST' });
  return gameId;
};

export const getGame = (gameId: string): Promise<Game> => request<Game>(base(gameId));

export const addGamePlayer = (gameId: string, name: string, role?: PlayerRole): Promise<Player> =>
  request<Player>(`${base(gameId)}/players`, {
    method: 'POST',
    body: role === undefined ? { name } : { name, role },
  });

export const removeGamePlayer = (gameId: string, playerId: string): Promise<void> =>
  request<void>(`${base(gameId)}/players/${playerId}`, { method: 'DELETE' });

export const toggleGamePriority = (gameId: string, playerId: string): Promise<Player> =>
  request<Player>(`${base(gameId)}/players/${playerId}`, { method: 'PATCH' });

/** Sets the player's position; null clears it. */
export const setGamePlayerRole = (
  gameId: string,
  playerId: string,
  role: PlayerRole | null
): Promise<Player> =>
  request<Player>(`${base(gameId)}/players/${playerId}/role`, { method: 'PUT', body: { role } });

export const reorderGamePlayers = (
  gameId: string,
  fromIndex: number,
  toIndex: number
): Promise<Game> =>
  request<Game>(`${base(gameId)}/players/reorder`, {
    method: 'POST',
    body: { fromIndex, toIndex },
  });

export const setTeamCount = (gameId: string, teamCount: number): Promise<Game> =>
  request<Game>(base(gameId), { method: 'PATCH', body: { teamCount } });

export const sortTeams = (gameId: string, playersPerTeam?: number): Promise<Game> =>
  request<Game>(
    `${base(gameId)}/sort${playersPerTeam === undefined ? '' : `?playersPerTeam=${playersPerTeam}`}`,
    { method: 'POST' }
  );
