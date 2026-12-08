import { describe, expect, it, vi } from 'vitest';
import { LeagueRoundService } from '../rounds.js';

const details = {
  placeName: 'Quadra',
  mapUrl: null,
  playTime: '20:00',
  costPerPlayerCents: 1500,
  maxPlayers: 12,
};
const ana = { id: 'p1', name: 'Ana', kind: 'regular', role: 'goalkeeper' };
const bia = { id: 'p2', name: 'Bia', kind: 'regular', role: null };
const caio = { id: 'p3', name: 'Caio', kind: 'rotating', role: 'attacker' };
const round = { id: 'r1', number: 1, roomId: 'room1', createdAt: 'now' };

const build = (players: unknown[] = [ana, bia]) => {
  const repo = {
    findRoster: vi.fn(async (): Promise<unknown> => ({ details, players })),
    record: vi.fn(async (): Promise<unknown> => ({ ok: true, data: round })),
    listOwned: vi.fn(async (): Promise<unknown> => [round]),
  };
  const rooms = {
    createRoomWithPlayers: vi.fn(async ({ players: ps }: { players: unknown[] }) => ({
      roomId: 'room1',
      playerIds: ps.map((_, i) => `rp${i}`),
    })),
  };
  return { service: new LeagueRoundService(repo as never, rooms as never), repo, rooms };
};

describe('createRound', () => {
  it('copies the roster in order with roles and details, and records the links', async () => {
    const { service, repo, rooms } = build([ana, bia, caio]);
    await expect(service.createRound('u', 'l', ['p3'])).resolves.toBe(round);
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', ['p3']);
    expect(rooms.createRoomWithPlayers).toHaveBeenCalledWith({
      players: [
        { name: 'Ana', role: 'goalkeeper' },
        { name: 'Bia', role: null },
        { name: 'Caio', role: 'attacker' },
      ],
      details,
    });
    expect(repo.record).toHaveBeenCalledWith('l', 'room1', [
      { leaguePlayerId: 'p1', roomPlayerId: 'rp0' },
      { leaguePlayerId: 'p2', roomPlayerId: 'rp1' },
      { leaguePlayerId: 'p3', roomPlayerId: 'rp2' },
    ]);
  });

  it('asks for no rotating player unless chosen, and ignores repeated ids', async () => {
    const { service, repo } = build();
    await service.createRound('u', 'l', []);
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', []);
    const second = build([ana, caio]);
    await second.service.createRound('u', 'l', ['p3', 'p3']);
    expect(second.repo.findRoster).toHaveBeenCalledWith('l', 'u', ['p3']);
  });

  it('is a 404 for a league that is not the owner, without opening a room', async () => {
    const { service, repo, rooms } = build();
    repo.findRoster.mockResolvedValue(null);
    await expect(service.createRound('u', 'l', [])).rejects.toMatchObject({
      statusCode: 404,
      code: 'LEAGUE_NOT_FOUND',
    });
    expect(rooms.createRoomWithPlayers).not.toHaveBeenCalled();
  });

  it('is a 400 when a chosen id is not a rotating player of the league', async () => {
    const { service, rooms, repo } = build([ana, bia]);
    await expect(service.createRound('u', 'l', ['foreign'])).rejects.toMatchObject({
      statusCode: 400,
      code: 'LEAGUE_PLAYER_NOT_ROTATING',
    });
    expect(rooms.createRoomWithPlayers).not.toHaveBeenCalled();
    expect(repo.record).not.toHaveBeenCalled();
  });

  it('is a 400 when there is nobody to put in the room', async () => {
    const { service, rooms } = build([]);
    await expect(service.createRound('u', 'l', [])).rejects.toMatchObject({
      statusCode: 400,
      code: 'LEAGUE_EMPTY_ROUND',
    });
    expect(rooms.createRoomWithPlayers).not.toHaveBeenCalled();
  });

  it('is a 409 when the round number was taken, after the room exists', async () => {
    const { service, repo, rooms } = build();
    repo.record.mockResolvedValue({ ok: false, reason: 'round_number_taken' });
    await expect(service.createRound('u', 'l', [])).rejects.toMatchObject({
      statusCode: 409,
      code: 'LEAGUE_ROUND_CONFLICT',
    });
    expect(rooms.createRoomWithPlayers).toHaveBeenCalledOnce();
  });

  it('lets an unexpected room failure through and records nothing', async () => {
    const { service, repo, rooms } = build();
    rooms.createRoomWithPlayers.mockRejectedValue(new Error('d1 down'));
    await expect(service.createRound('u', 'l', [])).rejects.toThrow('d1 down');
    expect(repo.record).not.toHaveBeenCalled();
  });
});

describe('listRounds', () => {
  it('returns the rounds of the owner league', async () => {
    const { service, repo } = build();
    await expect(service.listRounds('u', 'l')).resolves.toEqual([round]);
    expect(repo.listOwned).toHaveBeenCalledWith('l', 'u');
  });

  it('is a 404 when the league is not the owner', async () => {
    const { service, repo } = build();
    repo.listOwned.mockResolvedValue(null);
    await expect(service.listRounds('u', 'l')).rejects.toMatchObject({
      statusCode: 404,
      code: 'LEAGUE_NOT_FOUND',
    });
  });
});
