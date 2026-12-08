import type { LeagueRound, RoomPort } from '@modules/league/entity/index.js';
import {
  LeagueEmptyRound,
  LeagueNotFound,
  LeaguePlayerNotRotating,
  LeagueRoundConflict,
} from '@modules/league/error/index.js';
import type { LeagueRoundRepository } from '@modules/league/repository/rounds.js';

export class LeagueRoundService {
  constructor(
    private readonly repo: LeagueRoundRepository,
    private readonly rooms: RoomPort
  ) {}

  /**
   * Opens an ordinary room with the regular players and the chosen rotating ones in roster order, then
   * records the round. If recording fails, the room stays without a round. The ADR accepts that: it is
   * the same as any room abandoned today, so there is no cleanup.
   */
  async createRound(
    ownerUserId: string,
    leagueId: string,
    rotatingPlayerIds: string[]
  ): Promise<LeagueRound> {
    const chosen = [...new Set(rotatingPlayerIds)];
    const roster = await this.repo.findRoster(leagueId, ownerUserId, chosen);
    if (!roster) throw new LeagueNotFound(leagueId);
    // The roster holds a rotating player only when it was chosen and belongs to this league.
    const rotating = roster.players.filter((p) => p.kind === 'rotating');
    if (rotating.length !== chosen.length) throw new LeaguePlayerNotRotating();
    if (roster.players.length === 0) throw new LeagueEmptyRound();

    const room = await this.rooms.createRoomWithPlayers({
      players: roster.players.map((p) => ({ name: p.name, role: p.role })),
      details: roster.details,
    });
    const result = await this.repo.record(
      leagueId,
      room.roomId,
      roster.players.map((p, i) => ({ leaguePlayerId: p.id, roomPlayerId: room.playerIds[i]! }))
    );
    if (!result.ok) throw new LeagueRoundConflict();
    return result.data;
  }

  async listRounds(ownerUserId: string, leagueId: string): Promise<LeagueRound[]> {
    const rounds = await this.repo.listOwned(leagueId, ownerUserId);
    if (!rounds) throw new LeagueNotFound(leagueId);
    return rounds;
  }
}
