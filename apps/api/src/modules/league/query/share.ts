import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';

/**
 * Statement builders for the read-only stats link (ADR 20261210-046). The owner statements take the owner, so a
 * league that is not yours matches nothing. The public statements are keyed by the share token alone: a NULL
 * token is never bound, so only an owner-created token can match, and a revoked one matches nothing.
 */
export class LeagueShareQuery {
  constructor(private readonly db: Db) {}

  selectToken(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare('SELECT share_token FROM leagues WHERE id = ? AND owner_user_id = ?')
      .bind(leagueId, ownerUserId);
  }

  /** Keeps a token that is already there, so turning sharing on twice returns the same link. */
  enable(leagueId: string, ownerUserId: string, token: string): D1PreparedStatement {
    return this.db
      .prepare(
        'UPDATE leagues SET share_token = COALESCE(share_token, ?) WHERE id = ? AND owner_user_id = ?'
      )
      .bind(token, leagueId, ownerUserId);
  }

  disable(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare('UPDATE leagues SET share_token = NULL WHERE id = ? AND owner_user_id = ?')
      .bind(leagueId, ownerUserId);
  }

  selectOwned(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare('SELECT 1 AS found FROM leagues WHERE id = ? AND owner_user_id = ?')
      .bind(leagueId, ownerUserId);
  }

  selectSharedLeague(token: string): D1PreparedStatement {
    return this.db.prepare('SELECT name FROM leagues WHERE share_token = ?').bind(token);
  }

  selectSharedRoundCount(token: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT COUNT(*) AS rounds
         FROM league_rounds r
         JOIN leagues l ON l.id = r.league_id
         WHERE l.share_token = ?`
      )
      .bind(token);
  }

  /** Same mean as the owner's averages: half up in integer tenths, best first, then by name. */
  selectSharedAverages(token: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT p.name,
                (2 * SUM(s.value_tenths) + COUNT(*)) / (2 * COUNT(*)) AS average_tenths,
                COUNT(*) AS rounds
         FROM league_round_scores s
         JOIN league_rounds r ON r.id = s.round_id
         JOIN leagues l ON l.id = r.league_id
         JOIN league_players p ON p.id = s.league_player_id
         WHERE l.share_token = ? AND p.kind = 'regular'
         GROUP BY s.league_player_id, p.name
         ORDER BY average_tenths DESC, p.name COLLATE NOCASE`
      )
      .bind(token);
  }

  /** Same totals as the owner's stats: COUNT of a nullable column skips NULL ("not recorded"). */
  selectSharedStats(token: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT p.name,
                COALESCE(SUM(s.goals), 0) AS goals,
                COALESCE(SUM(s.assists), 0) AS assists,
                COUNT(s.goals) AS goal_rounds,
                COUNT(s.assists) AS assist_rounds,
                (SELECT COUNT(*)
                   FROM league_round_players rp
                   JOIN league_rounds r ON r.id = rp.round_id
                  WHERE rp.league_player_id = p.id AND r.league_id = p.league_id) AS played
         FROM league_players p
         JOIN leagues l ON l.id = p.league_id
         LEFT JOIN league_round_scores s ON s.league_player_id = p.id
         WHERE l.share_token = ? AND p.kind = 'regular'
         GROUP BY p.id
         ORDER BY p.position, p.id`
      )
      .bind(token);
  }

  /** Every player who has the best grade of the newest graded round, in roster order. */
  selectSharedBest(token: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT r.round_number, p.name, s.value_tenths
         FROM league_round_scores s
         JOIN league_rounds r ON r.id = s.round_id
         JOIN leagues l ON l.id = r.league_id
         JOIN league_players p ON p.id = s.league_player_id
         WHERE l.share_token = ? AND p.kind = 'regular'
           AND r.round_number = (
             SELECT MAX(r2.round_number)
             FROM league_rounds r2
             JOIN league_round_scores s2 ON s2.round_id = r2.id
             WHERE r2.league_id = l.id)
           AND s.value_tenths = (
             SELECT MAX(s3.value_tenths)
             FROM league_round_scores s3
             JOIN league_players p3 ON p3.id = s3.league_player_id
             WHERE s3.round_id = r.id AND p3.kind = 'regular')
         ORDER BY p.position, p.id`
      )
      .bind(token);
  }
}
