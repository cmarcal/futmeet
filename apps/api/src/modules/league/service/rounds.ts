import type { LeagueOfRoom } from '@futmeet/shared/types';
import type { LeagueRound, RoomPort } from '@modules/league/entity/index.js';
import {
  LeagueEmptyRound,
  LeagueNotFound,
  LeaguePlayerNotRotating,
  LeagueRoundConflict,
} from '@modules/league/error/index.js';
import type { FlagService } from '@modules/flags/service/index.js';
import type { LeagueRoundRepository } from '@modules/league/repository/rounds.js';

export const LEAGUE_BALANCED_DRAW_FLAG = 'league-balanced-draw';

/** With fewer rated players there is nothing to balance, so the round carries no ratings. */
const MIN_RATED_PLAYERS = 2;

export class LeagueRoundService {
  constructor(
    private readonly repo: LeagueRoundRepository,
    private readonly rooms: RoomPort,
    private readonly flags: FlagService
  ) {}

  /**
   * Opens an ordinary room with the regular players and the chosen rotating ones in roster order, then
   * records the round. If recording fails, the room stays without a round. The ADR accepts that: it is
   * the same as any room abandoned today, so there is no cleanup.
   *
   * With the flag `league-balanced-draw` on, the regular players carry their average as a rating, but only
   * when at least two of them have one. The flag is read here only: the room and the game never read it.
   */
  async createRound(
    ownerUserId: string,
    leagueId: string,
    rotatingPlayerIds: string[]
  ): Promise<LeagueRound> {
    const chosen = [...new Set(rotatingPlayerIds)];
    const balanced = (await this.flags.getFlags())[LEAGUE_BALANCED_DRAW_FLAG] === true;
    const roster = await this.repo.findRoster(leagueId, ownerUserId, chosen, balanced);
    if (!roster) throw new LeagueNotFound(leagueId);
    // The roster holds a rotating player only when it was chosen and belongs to this league.
    const rotating = roster.players.filter((p) => p.kind === 'rotating');
    if (rotating.length !== chosen.length) throw new LeaguePlayerNotRotating();
    if (roster.players.length === 0) throw new LeagueEmptyRound();

    const isRated = (p: { id: string; kind: string }): boolean =>
      balanced && p.kind === 'regular' && roster.averages.has(p.id);
    const useRatings = roster.players.filter(isRated).length >= MIN_RATED_PLAYERS;
    const room = await this.rooms.createRoomWithPlayers({
      players: roster.players.map((p) => ({
        name: p.name,
        role: p.role,
        ratingTenths: useRatings && isRated(p) ? roster.averages.get(p.id)! : null,
        // The league's regular players take the first teams, as a person would star them by hand.
        priority: p.kind === 'regular',
      })),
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

  async findLeagueOfRoom(ownerUserId: string, roomId: string): Promise<LeagueOfRoom> {
    const leagueId = await this.repo.findLeagueOfRoom(roomId, ownerUserId);
    if (!leagueId) throw new LeagueNotFound(roomId);
    return { leagueId };
  }

  async listRounds(ownerUserId: string, leagueId: string): Promise<LeagueRound[]> {
    const rounds = await this.repo.listOwned(leagueId, ownerUserId);
    if (!rounds) throw new LeagueNotFound(leagueId);
    return rounds;
  }
}
