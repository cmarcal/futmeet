import type { LeagueShare, SharedLeagueStats } from '@futmeet/shared/types';
import type { FlagService } from '@modules/flags/service/index.js';
import {
  LeagueNotAvailable,
  LeagueNotFound,
  SharedLeagueNotFound,
} from '@modules/league/error/index.js';
import type { LeagueShareRepository, ShareResult } from '@modules/league/repository/share.js';
import { LEAGUE_FLAG } from '@modules/league/service/index.js';
import { LEAGUE_SCORES_FLAG } from '@modules/league/service/scores.js';

/** 32 random bytes as base64url: 43 characters, 256 bits, unrelated to the league id. */
export const generateShareToken = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

export class LeagueShareService {
  constructor(
    private readonly repo: LeagueShareRepository,
    private readonly flags: FlagService,
    private readonly newToken: () => string = generateShareToken
  ) {}

  /** The link shows grades and stats, so it needs `league` and `league-scores` on. Off means 404, owner or public. */
  async requireEnabled(): Promise<void> {
    const flags = await this.flags.getFlags();
    if (flags[LEAGUE_FLAG] !== true || flags[LEAGUE_SCORES_FLAG] !== true) {
      throw new LeagueNotAvailable();
    }
  }

  async get(ownerUserId: string, leagueId: string): Promise<LeagueShare> {
    return this.unwrap(await this.repo.get(ownerUserId, leagueId), leagueId);
  }

  async enable(ownerUserId: string, leagueId: string): Promise<LeagueShare> {
    return this.unwrap(await this.repo.enable(ownerUserId, leagueId, this.newToken()), leagueId);
  }

  async disable(ownerUserId: string, leagueId: string): Promise<void> {
    this.unwrap(await this.repo.disable(ownerUserId, leagueId), leagueId);
  }

  async readShared(token: string): Promise<SharedLeagueStats> {
    const stats = await this.repo.readShared(token);
    if (!stats) throw new SharedLeagueNotFound();
    return stats;
  }

  private unwrap(result: ShareResult, leagueId: string): LeagueShare {
    if (result.ok) return result.data;
    throw new LeagueNotFound(leagueId);
  }
}
