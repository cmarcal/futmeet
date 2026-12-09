import type { FlagService } from '@modules/flags/service/index.js';
import type {
  LeagueDetail,
  LeagueDetails,
  LeaguePatch,
  LeaguePlayerKind,
  LeaguePlayerPatch,
  LeagueSummary,
} from '@modules/league/entity/index.js';
import type { PlayerRole } from '@futmeet/shared/types';
import {
  LeagueFull,
  LeagueNotAvailable,
  LeagueNotFound,
  LeaguePlayerNameTaken,
  LeaguePlayerNotFound,
  LeaguePlayerPositionInvalid,
} from '@modules/league/error/index.js';
import type { LeagueRepository, LeagueWriteResult } from '@modules/league/repository/index.js';

/** One answer per rejection the repository can report; the ids name what the caller asked for. */
const unwrap = <T>(result: LeagueWriteResult<T>, leagueId: string, playerId = ''): T => {
  if (result.ok) return result.data;
  switch (result.reason) {
    case 'league_not_found':
      throw new LeagueNotFound(leagueId);
    case 'player_not_found':
      throw new LeaguePlayerNotFound(playerId);
    case 'player_name_taken':
      throw new LeaguePlayerNameTaken();
    case 'league_full':
      throw new LeagueFull();
    case 'invalid_position':
      throw new LeaguePlayerPositionInvalid();
  }
};

export const LEAGUE_FLAG = 'league';

export class LeagueService {
  constructor(
    private readonly repo: LeagueRepository,
    private readonly flags: FlagService
  ) {}

  /** Off unless the flag is on. Read once per request, by the route middleware. */
  async requireEnabled(): Promise<void> {
    const flags = await this.flags.getFlags();
    if (flags[LEAGUE_FLAG] !== true) throw new LeagueNotAvailable();
  }

  async create(
    ownerUserId: string,
    name: string,
    players: string[],
    details: LeagueDetails
  ): Promise<LeagueDetail> {
    const result = await this.repo.create(ownerUserId, name, players, details);
    if (!result.ok) throw new LeaguePlayerNameTaken();
    return result.data;
  }

  list(ownerUserId: string): Promise<LeagueSummary[]> {
    return this.repo.listByOwner(ownerUserId);
  }

  async get(ownerUserId: string, leagueId: string): Promise<LeagueDetail> {
    const league = await this.repo.findOwned(leagueId, ownerUserId);
    if (!league) throw new LeagueNotFound(leagueId);
    return league;
  }

  async update(ownerUserId: string, leagueId: string, patch: LeaguePatch): Promise<LeagueDetail> {
    return unwrap(await this.repo.update(ownerUserId, leagueId, patch), leagueId);
  }

  async addPlayer(
    ownerUserId: string,
    leagueId: string,
    name: string,
    kind: LeaguePlayerKind,
    role: PlayerRole | null
  ): Promise<LeagueDetail> {
    return unwrap(await this.repo.addPlayer(ownerUserId, leagueId, name, kind, role), leagueId);
  }

  async updatePlayer(
    ownerUserId: string,
    leagueId: string,
    playerId: string,
    patch: LeaguePlayerPatch
  ): Promise<LeagueDetail> {
    return unwrap(
      await this.repo.updatePlayer(ownerUserId, leagueId, playerId, patch),
      leagueId,
      playerId
    );
  }

  async delete(ownerUserId: string, leagueId: string): Promise<void> {
    unwrap(await this.repo.delete(ownerUserId, leagueId), leagueId);
  }

  async removePlayer(ownerUserId: string, leagueId: string, playerId: string): Promise<void> {
    unwrap(await this.repo.removePlayer(ownerUserId, leagueId, playerId), leagueId, playerId);
  }
}
