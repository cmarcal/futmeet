import type { Db } from '@core/framework/d1/index.js';
import type { LeagueShare, SharedLeagueStats } from '@futmeet/shared/types';
import { LeagueShareQuery } from '@modules/league/query/share.js';

export type ShareResult =
  { ok: true; data: LeagueShare } | { ok: false; reason: 'league_not_found' };

interface TokenRow {
  share_token: string | null;
}
interface NameRow {
  name: string;
}
interface CountRow {
  rounds: number;
}
interface AverageRow {
  name: string;
  average_tenths: number;
  rounds: number;
}
interface StatsRow {
  name: string;
  goals: number;
  assists: number;
  goal_rounds: number;
  assist_rounds: number;
  played: number;
}
interface BestRow {
  round_number: number;
  name: string;
  value_tenths: number;
}

/** D1 has no interactive transaction: each call is one `db.batch`. See ADR 20261129-021. */
export class LeagueShareRepository {
  private readonly q: LeagueShareQuery;

  constructor(private readonly db: Db) {
    this.q = new LeagueShareQuery(db);
  }

  async get(ownerUserId: string, leagueId: string): Promise<ShareResult> {
    const row = await this.q.selectToken(leagueId, ownerUserId).first<TokenRow>();
    return row ? { ok: true, data: { token: row.share_token } } : this.notFound();
  }

  /** One batch: set the token when there is none, then read it back, so a repeat call returns the same link. */
  async enable(ownerUserId: string, leagueId: string, token: string): Promise<ShareResult> {
    const [, read] = await this.db.batch<TokenRow>([
      this.q.enable(leagueId, ownerUserId, token),
      this.q.selectToken(leagueId, ownerUserId),
    ]);
    const row = read!.results[0];
    return row ? { ok: true, data: { token: row.share_token } } : this.notFound();
  }

  async disable(ownerUserId: string, leagueId: string): Promise<ShareResult> {
    const [, owned] = await this.db.batch<{ found: number }>([
      this.q.disable(leagueId, ownerUserId),
      this.q.selectOwned(leagueId, ownerUserId),
    ]);
    return owned!.results.length > 0 ? { ok: true, data: { token: null } } : this.notFound();
  }

  /** The public answer for a token, or null when no league has it (unknown or revoked). One batch. */
  async readShared(token: string): Promise<SharedLeagueStats | null> {
    const [league, rounds, averages, stats, best] = await this.db.batch<
      NameRow | CountRow | AverageRow | StatsRow | BestRow
    >([
      this.q.selectSharedLeague(token),
      this.q.selectSharedRoundCount(token),
      this.q.selectSharedAverages(token),
      this.q.selectSharedStats(token),
      this.q.selectSharedBest(token),
    ]);
    const leagueRow = league!.results[0] as NameRow | undefined;
    if (!leagueRow) return null;
    const bestRows = best!.results as BestRow[];
    return {
      league: { name: leagueRow.name },
      roundsHeld: (rounds!.results[0] as CountRow).rounds,
      averages: (averages!.results as AverageRow[]).map((row) => ({
        name: row.name,
        averageTenths: row.average_tenths,
        rounds: row.rounds,
      })),
      stats: (stats!.results as StatsRow[]).map((row) => ({
        name: row.name,
        goals: row.goals,
        assists: row.assists,
        goalRounds: row.goal_rounds,
        assistRounds: row.assist_rounds,
        played: row.played,
      })),
      bestOfWeek: bestRows[0]
        ? {
            roundNumber: bestRows[0].round_number,
            names: bestRows.map((row) => row.name),
            valueTenths: bestRows[0].value_tenths,
          }
        : null,
    };
  }

  private notFound(): ShareResult {
    return { ok: false, reason: 'league_not_found' };
  }
}
