import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { RoomController } from '../index.js';

const mockService = {
  createRoom: vi.fn(),
  getRoom: vi.fn(),
  updateDetails: vi.fn(),
  addPlayer: vi.fn(),
  removePlayer: vi.fn(),
  togglePriority: vi.fn(),
  setRole: vi.fn(),
  reorderPlayers: vi.fn(),
  clearPlayers: vi.fn(),
  startGame: vi.fn(),
};

const controller = new RoomController(mockService as never);

const app = new Hono();
app.post('/rooms', controller.createRoom);
app.get('/rooms/:roomId', controller.getRoom);
app.put('/rooms/:roomId/details', controller.updateDetails);
app.post('/rooms/:roomId/players', controller.addPlayer);
app.patch('/rooms/:roomId/players/:playerId', controller.togglePriority);
app.put('/rooms/:roomId/players/:playerId/role', controller.setRole);
app.delete('/rooms/:roomId/players/:playerId', controller.removePlayer);
app.post('/rooms/:roomId/players/reorder', controller.reorderPlayers);
app.delete('/rooms/:roomId/players', controller.clearPlayers);
app.post('/rooms/:roomId/start', controller.startGame);

const json = (body: unknown) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RoomController.createRoom', () => {
  it('calls service.createRoom and replies 201 with { roomId }', async () => {
    mockService.createRoom.mockResolvedValue({ id: 'room-abc', players: [] });
    const res = await app.request('/rooms', { method: 'POST' });
    expect(mockService.createRoom).toHaveBeenCalledOnce();
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ roomId: 'room-abc' });
  });
});

describe('RoomController.createRoom visibility', () => {
  it('ignores a visibility value in the body and passes nothing to the service', async () => {
    mockService.createRoom.mockResolvedValue({ id: 'room-abc', players: [] });
    const res = await app.request('/rooms', json({ visibility: 'private' }));
    expect(res.status).toBe(201);
    expect(mockService.createRoom).toHaveBeenCalledWith();
  });
});

describe('RoomController.getRoom', () => {
  it('calls service.getRoom with the roomId param and replies 200 with the room', async () => {
    const room = { id: 'room-abc', players: [] };
    mockService.getRoom.mockResolvedValue(room);
    const res = await app.request('/rooms/room-abc');
    expect(mockService.getRoom).toHaveBeenCalledWith('room-abc');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(room);
  });
});

describe('RoomController.updateDetails', () => {
  it('passes the roomId and body to the service and replies 200 with the saved details', async () => {
    const details = {
      date: '2026-12-05',
      time: null,
      placeName: 'Quadra',
      mapUrl: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    };
    mockService.updateDetails.mockResolvedValue(details);
    const res = await app.request('/rooms/room-abc/details', { ...json(details), method: 'PUT' });
    expect(mockService.updateDetails).toHaveBeenCalledWith('room-abc', details);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(details);
  });
});

describe('RoomController.addPlayer', () => {
  it('passes roomId, name and notes to the service and replies 201 with the player', async () => {
    const player = { id: 'p1', name: 'Alice' };
    mockService.addPlayer.mockResolvedValue(player);
    const res = await app.request('/rooms/room-abc/players', json({ name: 'Alice', notes: 'GK' }));
    expect(mockService.addPlayer).toHaveBeenCalledWith('room-abc', 'Alice', 'GK', undefined);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(player);
  });

  it('passes undefined notes when the body has none', async () => {
    mockService.addPlayer.mockResolvedValue({});
    await app.request('/rooms/room-abc/players', json({ name: 'Alice' }));
    expect(mockService.addPlayer).toHaveBeenCalledWith('room-abc', 'Alice', undefined, undefined);
  });
});

describe('RoomController.removePlayer', () => {
  it('calls service.removePlayer with (roomId, playerId) and replies 204 with no body', async () => {
    mockService.removePlayer.mockResolvedValue(undefined);
    const res = await app.request('/rooms/room-abc/players/p1', { method: 'DELETE' });
    expect(mockService.removePlayer).toHaveBeenCalledWith('room-abc', 'p1');
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });
});

describe('RoomController.togglePriority', () => {
  it('calls service.togglePriority with (roomId, playerId) and replies with the player', async () => {
    const player = { id: 'p1', priority: true };
    mockService.togglePriority.mockResolvedValue(player);
    const res = await app.request('/rooms/room-abc/players/p1', { method: 'PATCH' });
    expect(mockService.togglePriority).toHaveBeenCalledWith('room-abc', 'p1');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(player);
  });
});

describe('RoomController.reorderPlayers', () => {
  it('calls service.reorderPlayers with (roomId, from, to) and replies with the room', async () => {
    const room = { id: 'room-abc', players: [] };
    mockService.reorderPlayers.mockResolvedValue(room);
    const res = await app.request(
      '/rooms/room-abc/players/reorder',
      json({ fromIndex: 0, toIndex: 2 })
    );
    expect(mockService.reorderPlayers).toHaveBeenCalledWith('room-abc', 0, 2);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(room);
  });
});

describe('RoomController.clearPlayers', () => {
  it('calls service.clearPlayers with the roomId and replies 204 with no body', async () => {
    mockService.clearPlayers.mockResolvedValue(undefined);
    const res = await app.request('/rooms/room-abc/players', { method: 'DELETE' });
    expect(mockService.clearPlayers).toHaveBeenCalledWith('room-abc');
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });
});

describe('RoomController.startGame', () => {
  it('calls service.startGame with the roomId and replies 201 with the game', async () => {
    const game = { id: 'game-1' };
    mockService.startGame.mockResolvedValue({ game, created: true });
    const res = await app.request('/rooms/room-abc/start', { method: 'POST' });
    expect(mockService.startGame).toHaveBeenCalledWith('room-abc');
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual(game);
  });

  it('replies 200 with the existing game when the room was already started', async () => {
    const game = { id: 'game-1' };
    mockService.startGame.mockResolvedValue({ game, created: false });
    const res = await app.request('/rooms/room-abc/start', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(game);
  });
});

describe('RoomController without route params', () => {
  it('passes an empty id to the service when the route declares no param', async () => {
    const bare = new Hono();
    bare.get('/get', controller.getRoom);
    bare.post('/add', controller.addPlayer);
    bare.delete('/remove', controller.removePlayer);
    bare.patch('/toggle', controller.togglePriority);
    bare.put('/role', controller.setRole);
    bare.post('/reorder', controller.reorderPlayers);
    bare.delete('/clear', controller.clearPlayers);
    bare.post('/start', controller.startGame);
    for (const method of Object.values(mockService)) method.mockResolvedValue({});

    await bare.request('/get');
    await bare.request('/add', json({ name: 'Bob' }));
    await bare.request('/remove', { method: 'DELETE' });
    await bare.request('/toggle', { method: 'PATCH' });
    await bare.request('/role', { ...json({ role: null }), method: 'PUT' });
    await bare.request('/reorder', json({ fromIndex: 0, toIndex: 1 }));
    await bare.request('/clear', { method: 'DELETE' });
    await bare.request('/start', { method: 'POST' });

    expect(mockService.getRoom).toHaveBeenCalledWith('');
    expect(mockService.removePlayer).toHaveBeenCalledWith('', '');
    expect(mockService.togglePriority).toHaveBeenCalledWith('', '');
    expect(mockService.setRole).toHaveBeenCalledWith('', '', null);
    expect(mockService.clearPlayers).toHaveBeenCalledWith('');
    expect(mockService.startGame).toHaveBeenCalledWith('');
  });
});

describe('RoomController.setRole', () => {
  it('calls service.setRole with (roomId, playerId, role) and replies with the player', async () => {
    const player = { id: 'p1', role: 'midfielder' };
    mockService.setRole.mockResolvedValue(player);
    const res = await app.request('/rooms/room-abc/players/p1/role', {
      ...json({ role: 'midfielder' }),
      method: 'PUT',
    });
    expect(mockService.setRole).toHaveBeenCalledWith('room-abc', 'p1', 'midfielder');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(player);
  });

  it('passes null through to clear the role', async () => {
    mockService.setRole.mockResolvedValue({ id: 'p1' });
    await app.request('/rooms/room-abc/players/p1/role', {
      ...json({ role: null }),
      method: 'PUT',
    });
    expect(mockService.setRole).toHaveBeenCalledWith('room-abc', 'p1', null);
  });
});

describe('RoomController.addPlayer with a role', () => {
  it('passes the role from the body to the service', async () => {
    mockService.addPlayer.mockResolvedValue({ id: 'p1' });
    await app.request('/rooms/room-abc/players', json({ name: 'Bob', role: 'attacker' }));
    expect(mockService.addPlayer).toHaveBeenCalledWith('room-abc', 'Bob', undefined, 'attacker');
  });
});
