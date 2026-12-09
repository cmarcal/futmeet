import type { FlagService } from '@modules/flags/service/index.js';
import type {
  HistoryRound,
  LeagueHistory,
  LeagueScoreInput,
} from '@modules/league/entity/index.js';
import {
  LeagueNotAvailable,
  LeagueNotFound,
  LeagueRoundLocked,
  LeagueRoundNotFound,
  LeagueScorePlayerNotEligible,
} from '@modules/league/error/index.js';
import type { LeagueScoreRepository } from '@modules/league/repository/scores.js';

export const LEAGUE_SCORES_FLAG = 'league-scores';

export class LeagueScoreService {
  constructor(
    private readonly repo: LeagueScoreRepository,
    private readonly flags: FlagService
  ) {}

  /** Off unless the flag is on. Runs after the `league` check, so both flags are needed. */
  async requireEnabled(): Promise<void> {
    const flags = await this.flags.getFlags();
    if (flags[LEAGUE_SCORES_FLAG] !== true) throw new LeagueNotAvailable();
  }

  async writeScores(
    ownerUserId: string,
    leagueId: string,
    roundId: string,
    scores: LeagueScoreInput[]
  ): Promise<HistoryRound> {
    const result = await this.repo.write(ownerUserId, leagueId, roundId, scores);
    if (result.ok) return result.data;
    switch (result.reason) {
      case 'league_not_found':
        throw new LeagueNotFound(leagueId);
      case 'round_not_found':
        throw new LeagueRoundNotFound(roundId);
      case 'round_locked':
        throw new LeagueRoundLocked(roundId);
      case 'player_not_eligible':
        throw new LeagueScorePlayerNotEligible();
    }
  }

  async history(ownerUserId: string, leagueId: string): Promise<LeagueHistory> {
    const history = await this.repo.history(ownerUserId, leagueId);
    if (!history) throw new LeagueNotFound(leagueId);
    return history;
  }
}
