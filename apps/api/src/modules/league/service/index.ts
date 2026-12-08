import type { FlagService } from '@modules/flags/service/index.js';
import type { LeagueDetail, LeagueDetails, LeagueSummary } from '@modules/league/entity/index.js';
import {
  LeagueNotAvailable,
  LeagueNotFound,
  LeaguePlayerNameTaken,
} from '@modules/league/error/index.js';
import type { LeagueRepository } from '@modules/league/repository/index.js';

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
}
