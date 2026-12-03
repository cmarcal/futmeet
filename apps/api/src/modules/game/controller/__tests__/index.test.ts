import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { GameController } from '../index.js';

const mockService = {
  createGame: vi.fn(),
  getGame: vi.fn(),
  addPlayer: vi.fn(),
  removePlayer: vi.fn(),
  togglePriority: vi.fn(),
  setRole: vi.fn(),
  reorderPlayers: vi.fn(),
  setTeamCount: vi.fn(),
  sortTeams: vi.fn(),
};

const controller = new GameController(mockService as never);

const app = new Hono();
app.post('/games', controller.createGame);
app.get('/games/:gameId', controller.getGame);
app.post('/games/:gameId/players', controller.addPlayer);
app.patch('/games/:gameId/players/:playerId', controller.togglePriority);
app.put('/games/:gameId/players/:playerId/role', controller.setRole);
app.delete('/games/:gameId/players/:playerId', controller.removePlayer);
app.post('/games/:gameId/players/reorder', controller.reorderPlayers);
app.patch('/games/:gameId', controller.setTeamCount);
app.post('/games/:gameId/sort', controller.sortTeams);

const json = (body: unknown, method = 'POST') => ({
  method,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

beforeEach(() => vi.clearAllMocks());

describe('GameController.createGame', () => {
  it('calls service.createGame and replies 201 with { gameId }', async () => {
    mockService.createGame.mockResolvedValue({ id: 'game123' });
    const res = await app.request('/games', { method: 'POST' });
    expect(mockService.createGame).toHaveBeenCalledOnce();
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ gameId: 'game123' });
  });
});

describe('GameController.getGame', () => {
  it('calls service.getGame with the gameId param and replies 200 with the game', async () => {
    const game = { id: 'game123', players: [] };
    mockService.getGame.mockResolvedValue(game);
    const res = await app.request('/games/game123');
    expect(mockService.getGame).toHaveBeenCalledWith('game123');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(game);
  });
});

describe('GameController.addPlayer', () => {
  it('passes gameId, name and notes to the service and replies 201 with the player', async () => {
    const player = { id: 'p1', name: 'Bob' };
    mockService.addPlayer.mockResolvedValue(player);
    const res = await app.request('/games/game123/players', json({ name: 'Bob', notes: 'n' }));
    expect(mockService.addPlayer).toHaveBeenCalledWith('game123', 'Bob', 'n', undefined);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(player);
  });
});

describe('GameController.removePlayer', () => {
  it('calls service.removePlayer with (gameId, playerId) and replies 204 with no body', async () => {
    mockService.removePlayer.mockResolvedValue(undefined);
    const res = await app.request('/games/game123/players/p1', { method: 'DELETE' });
    expect(mockService.removePlayer).toHaveBeenCalledWith('game123', 'p1');
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });
});

describe('GameController.togglePriority', () => {
  it('calls service.togglePriority with (gameId, playerId) and replies with the player', async () => {
    const player = { id: 'p1', priority: true };
    mockService.togglePriority.mockResolvedValue(player);
    const res = await app.request('/games/game123/players/p1', { method: 'PATCH' });
    expect(mockService.togglePriority).toHaveBeenCalledWith('game123', 'p1');
    expect(await res.json()).toEqual(player);
  });
});

describe('GameController.reorderPlayers', () => {
  it('calls service.reorderPlayers with (gameId, from, to) and replies with the game', async () => {
    const game = { id: 'game123', players: [] };
    mockService.reorderPlayers.mockResolvedValue(game);
    const res = await app.request(
      '/games/game123/players/reorder',
      json({ fromIndex: 0, toIndex: 2 })
    );
    expect(mockService.reorderPlayers).toHaveBeenCalledWith('game123', 0, 2);
    expect(await res.json()).toEqual(game);
  });
});

describe('GameController.setTeamCount', () => {
  it('calls service.setTeamCount with (gameId, teamCount) and replies with the game', async () => {
    const game = { id: 'game123', teamCount: 4 };
    mockService.setTeamCount.mockResolvedValue(game);
    const res = await app.request('/games/game123', json({ teamCount: 4 }, 'PATCH'));
    expect(mockService.setTeamCount).toHaveBeenCalledWith('game123', 4);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(game);
  });
});

describe('GameController.sortTeams', () => {
  it('calls service.sortTeams with the gameId and replies with the game', async () => {
    const game = { id: 'game123', teams: [] };
    mockService.sortTeams.mockResolvedValue(game);
    const res = await app.request('/games/game123/sort', { method: 'POST' });
    expect(mockService.sortTeams).toHaveBeenCalledWith('game123', undefined);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(game);
  });

  it('passes the playersPerTeam query to the service as a number', async () => {
    mockService.sortTeams.mockResolvedValue({ id: 'game123', teams: [] });
    await app.request('/games/game123/sort?playersPerTeam=6', { method: 'POST' });
    expect(mockService.sortTeams).toHaveBeenCalledWith('game123', 6);
  });
});

describe('GameController without route params', () => {
  it('passes an empty id to the service when the route declares no param', async () => {
    const bare = new Hono();
    bare.get('/get', controller.getGame);
    bare.post('/add', controller.addPlayer);
    bare.delete('/remove', controller.removePlayer);
    bare.patch('/toggle', controller.togglePriority);
    bare.put('/role', controller.setRole);
    bare.post('/reorder', controller.reorderPlayers);
    bare.patch('/count', controller.setTeamCount);
    bare.post('/sort', controller.sortTeams);
    for (const method of Object.values(mockService)) method.mockResolvedValue({});

    await bare.request('/get');
    await bare.request('/add', json({ name: 'Bob' }));
    await bare.request('/remove', { method: 'DELETE' });
    await bare.request('/toggle', { method: 'PATCH' });
    await bare.request('/role', json({ role: null }, 'PUT'));
    await bare.request('/reorder', json({ fromIndex: 0, toIndex: 1 }));
    await bare.request('/count', json({ teamCount: 2 }, 'PATCH'));
    await bare.request('/sort', { method: 'POST' });

    expect(mockService.getGame).toHaveBeenCalledWith('');
    expect(mockService.addPlayer).toHaveBeenCalledWith('', 'Bob', undefined, undefined);
    expect(mockService.removePlayer).toHaveBeenCalledWith('', '');
    expect(mockService.togglePriority).toHaveBeenCalledWith('', '');
    expect(mockService.setRole).toHaveBeenCalledWith('', '', null);
    expect(mockService.reorderPlayers).toHaveBeenCalledWith('', 0, 1);
    expect(mockService.setTeamCount).toHaveBeenCalledWith('', 2);
    expect(mockService.sortTeams).toHaveBeenCalledWith('', undefined);
  });
});

describe('GameController.setRole', () => {
  it('calls service.setRole with (gameId, playerId, role) and replies with the player', async () => {
    const player = { id: 'p1', role: 'midfielder' };
    mockService.setRole.mockResolvedValue(player);
    const res = await app.request(
      '/games/game123/players/p1/role',
      json({ role: 'midfielder' }, 'PUT')
    );
    expect(mockService.setRole).toHaveBeenCalledWith('game123', 'p1', 'midfielder');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(player);
  });

  it('passes null through to clear the role', async () => {
    mockService.setRole.mockResolvedValue({ id: 'p1' });
    await app.request('/games/game123/players/p1/role', json({ role: null }, 'PUT'));
    expect(mockService.setRole).toHaveBeenCalledWith('game123', 'p1', null);
  });
});

describe('GameController.addPlayer with a role', () => {
  it('passes the role from the body to the service', async () => {
    mockService.addPlayer.mockResolvedValue({ id: 'p1' });
    await app.request('/games/game123/players', json({ name: 'Bob', role: 'attacker' }));
    expect(mockService.addPlayer).toHaveBeenCalledWith('game123', 'Bob', undefined, 'attacker');
  });
});
