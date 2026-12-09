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

const build = (
  players: unknown[] = [ana, bia],
  averages = new Map<string, number>(),
  on = false
) => {
  const repo = {
    findRoster: vi.fn(async (): Promise<unknown> => ({ details, players, averages })),
    record: vi.fn(async (): Promise<unknown> => ({ ok: true, data: round })),
    listOwned: vi.fn(async (): Promise<unknown> => [round]),
    findLeagueOfRoom: vi.fn(async (): Promise<string | null> => 'league1'),
  };
  const rooms = {
    createRoomWithPlayers: vi.fn(async ({ players: ps }: { players: unknown[] }) => ({
      roomId: 'room1',
      playerIds: ps.map((_, i) => `rp${i}`),
    })),
  };
  const flags = { getFlags: vi.fn(async () => ({ 'league-balanced-draw': on })) };
  return {
    service: new LeagueRoundService(repo as never, rooms as never, flags as never),
    repo,
    rooms,
    flags,
  };
};

describe('createRound', () => {
  it('copies the roster in order with roles and details, and records the links', async () => {
    const { service, repo, rooms } = build([ana, bia, caio]);
    await expect(service.createRound('u', 'l', ['p3'])).resolves.toBe(round);
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', ['p3'], false);
    expect(rooms.createRoomWithPlayers).toHaveBeenCalledWith({
      players: [
        { name: 'Ana', role: 'goalkeeper', ratingTenths: null, priority: true },
        { name: 'Bia', role: null, ratingTenths: null, priority: true },
        { name: 'Caio', role: 'attacker', ratingTenths: null, priority: false },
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
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', [], false);
    const second = build([ana, caio]);
    await second.service.createRound('u', 'l', ['p3', 'p3']);
    expect(second.repo.findRoster).toHaveBeenCalledWith('l', 'u', ['p3'], false);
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

describe('createRound with the balanced draw', () => {
  const rated = (n: number) =>
    new Map(['p1', 'p2', 'p3'].slice(0, n).map((id, i) => [id, 80 - i * 5]));
  const ratingsOf = (rooms: { createRoomWithPlayers: ReturnType<typeof vi.fn> }) =>
    (
      rooms.createRoomWithPlayers.mock.calls[0]![0] as {
        players: { ratingTenths: number | null }[];
      }
    ).players.map((p) => p.ratingTenths);

  it('with the flag off asks for no averages and writes no rating', async () => {
    const { service, repo, rooms } = build([ana, bia], rated(2), false);
    await service.createRound('u', 'l', []);
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', [], false);
    expect(ratingsOf(rooms)).toEqual([null, null]);
  });

  it('reads the flag once per round', async () => {
    const { service, flags } = build([ana, bia], rated(2), true);
    await service.createRound('u', 'l', []);
    expect(flags.getFlags).toHaveBeenCalledOnce();
  });

  it('with the flag on and two averages copies them to the regular players', async () => {
    const { service, repo, rooms } = build([ana, bia], rated(2), true);
    await service.createRound('u', 'l', []);
    expect(repo.findRoster).toHaveBeenCalledWith('l', 'u', [], true);
    expect(ratingsOf(rooms)).toEqual([80, 75]);
  });

  it('writes null for rotating players and players without an average', async () => {
    const dani = { id: 'p4', name: 'Dani', kind: 'regular', role: null };
    const averages = new Map([
      ['p1', 80],
      ['p2', 75],
      ['p3', 60],
    ]);
    const { service, rooms } = build([ana, bia, caio, dani], averages, true);
    await service.createRound('u', 'l', ['p3']);
    expect(ratingsOf(rooms)).toEqual([80, 75, null, null]);
  });

  it('writes no rating when fewer than two regular players have an average', async () => {
    const { service, rooms } = build([ana, bia], rated(1), true);
    await service.createRound('u', 'l', []);
    expect(ratingsOf(rooms)).toEqual([null, null]);
  });

  it('does not count the average of a rotating player', async () => {
    const { service, rooms } = build(
      [ana, caio],
      new Map([
        ['p1', 80],
        ['p3', 70],
      ]),
      true
    );
    await service.createRound('u', 'l', ['p3']);
    expect(ratingsOf(rooms)).toEqual([null, null]);
  });

  it('answers with the round only', async () => {
    const { service } = build([ana, bia], rated(2), true);
    expect(JSON.stringify(await service.createRound('u', 'l', []))).not.toMatch(/rating|80|75/i);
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

describe('findLeagueOfRoom', () => {
  it('returns the league id for the owner', async () => {
    const { service, repo } = build();
    repo.findLeagueOfRoom.mockResolvedValue('league1');
    await expect(service.findLeagueOfRoom('u', 'room1')).resolves.toEqual({ leagueId: 'league1' });
    expect(repo.findLeagueOfRoom).toHaveBeenCalledWith('room1', 'u');
  });

  it('is a 404 without revealing why when there is none', async () => {
    const { service, repo } = build();
    repo.findLeagueOfRoom.mockResolvedValue(null);
    await expect(service.findLeagueOfRoom('u', 'room1')).rejects.toMatchObject({
      statusCode: 404,
      code: 'LEAGUE_NOT_FOUND',
    });
  });
});
