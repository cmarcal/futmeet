import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';
import type { LeagueScoreInput } from '@modules/league/entity/index.js';

/** A round of the same league with a higher number than the round bound to `?`. The round is then closed. */
const NEWER_ROUND = `SELECT 1 FROM league_rounds cur
  JOIN league_rounds newer ON newer.league_id = cur.league_id AND newer.round_number > cur.round_number
  WHERE cur.id = ?`;

/**
 * True when every player in the JSON list (`?`, an array of `{ p, v }`) is a regular player in the round and
 * the round belongs to the league and the owner and is the newest of its league. The ids travel as one JSON value, so the number of
 * bound parameters does not grow with the list. The parameters are the round, league, owner, the list, its size, then the round again for the newest check.
 */
const ALL_ELIGIBLE = `(
  SELECT COUNT(*)
  FROM league_round_players rp
  JOIN league_rounds r ON r.id = rp.round_id
  JOIN leagues l ON l.id = r.league_id
  JOIN league_players p ON p.id = rp.league_player_id
  WHERE rp.round_id = ? AND r.league_id = ? AND l.owner_user_id = ?
    AND p.league_id = r.league_id AND p.kind = 'regular'
    AND rp.league_player_id IN (SELECT json_extract(j.value, '$.p') FROM json_each(?) j)
) = ?
AND NOT EXISTS (${NEWER_ROUND})`;

/** Statement builders for round grades. Reads take the owner, so a league that is not yours returns no rows. */
export class LeagueScoreQuery {
  constructor(private readonly db: Db) {}

  private eligibleBinds(
    roundId: string,
    leagueId: string,
    ownerUserId: string,
    scores: LeagueScoreInput[]
  ): unknown[] {
    return [roundId, leagueId, ownerUserId, toJson(scores), scores.length, roundId];
  }

  /** Inserts or updates the entries that have a value, only when every entry is eligible. */
  upsertScores(
    roundId: string,
    leagueId: string,
    ownerUserId: string,
    scores: LeagueScoreInput[],
    now: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO league_round_scores (round_id, league_player_id, value_tenths, goals, assists, updated_at)
         SELECT ?, json_extract(j.value, '$.p'), json_extract(j.value, '$.v'),
                json_extract(j.value, '$.g'), json_extract(j.value, '$.a'), ?
         FROM json_each(?) j
         WHERE json_extract(j.value, '$.v') IS NOT NULL AND ${ALL_ELIGIBLE}
         ON CONFLICT (round_id, league_player_id)
         DO UPDATE SET value_tenths = excluded.value_tenths, goals = excluded.goals,
                       assists = excluded.assists, updated_at = excluded.updated_at`
      )
      .bind(
        roundId,
        now,
        toJson(scores),
        ...this.eligibleBinds(roundId, leagueId, ownerUserId, scores)
      );
  }

  /** Deletes the grades of the entries with a null value, only when every entry is eligible. */
  deleteScores(
    roundId: string,
    leagueId: string,
    ownerUserId: string,
    scores: LeagueScoreInput[]
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `DELETE FROM league_round_scores
         WHERE round_id = ?
           AND league_player_id IN (
             SELECT json_extract(j.value, '$.p') FROM json_each(?) j WHERE json_extract(j.value, '$.v') IS NULL
           )
           AND ${ALL_ELIGIBLE}`
      )
      .bind(roundId, toJson(scores), ...this.eligibleBinds(roundId, leagueId, ownerUserId, scores));
  }

  /** One row when every entry is eligible, none otherwise. Runs in the same batch as the writes. */
  selectEligible(
    roundId: string,
    leagueId: string,
    ownerUserId: string,
    scores: LeagueScoreInput[]
  ): D1PreparedStatement {
    return this.db
      .prepare(`SELECT 1 AS found WHERE ${ALL_ELIGIBLE}`)
      .bind(...this.eligibleBinds(roundId, leagueId, ownerUserId, scores));
  }

  /** One row when a newer round exists in the league of the round, none otherwise. */
  selectLocked(roundId: string): D1PreparedStatement {
    return this.db.prepare(`SELECT 1 AS found WHERE EXISTS (${NEWER_ROUND})`).bind(roundId);
  }

  selectRound(roundId: string, leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT r.id, r.round_number, r.room_id, r.created_at
         FROM league_rounds r
         JOIN leagues l ON l.id = r.league_id
         WHERE r.id = ? AND r.league_id = ? AND l.owner_user_id = ?`
      )
      .bind(roundId, leagueId, ownerUserId);
  }

  selectRoundScores(roundId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT s.round_id, s.league_player_id AS player_id, s.value_tenths, s.goals, s.assists
         FROM league_round_scores s
         JOIN league_players p ON p.id = s.league_player_id
         WHERE s.round_id = ?
         ORDER BY p.position`
      )
      .bind(roundId);
  }

  selectRoundPlayers(roundId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT rp.round_id, rp.league_player_id AS player_id
         FROM league_round_players rp
         JOIN league_players p ON p.id = rp.league_player_id
         WHERE rp.round_id = ?
         ORDER BY p.position, p.id`
      )
      .bind(roundId);
  }

  /** Who played each round of the owner's league, in roster order. */
  selectLeagueRoundPlayers(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT rp.round_id, rp.league_player_id AS player_id
         FROM league_round_players rp
         JOIN league_rounds r ON r.id = rp.round_id
         JOIN leagues l ON l.id = r.league_id
         JOIN league_players p ON p.id = rp.league_player_id
         WHERE r.league_id = ? AND l.owner_user_id = ?
         ORDER BY p.position, p.id`
      )
      .bind(leagueId, ownerUserId);
  }

  /** Every grade of the owner's league, in roster order. */
  selectLeagueScores(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT s.round_id, s.league_player_id AS player_id, s.value_tenths, s.goals, s.assists
         FROM league_round_scores s
         JOIN league_rounds r ON r.id = s.round_id
         JOIN leagues l ON l.id = r.league_id
         JOIN league_players p ON p.id = s.league_player_id
         WHERE r.league_id = ? AND l.owner_user_id = ?
         ORDER BY p.position`
      )
      .bind(leagueId, ownerUserId);
  }

  /**
   * Totals per regular player of the owner's league, in roster order, with a row for players who have no
   * stats yet. The COUNT of a nullable column skips NULL, which is what "not recorded" needs.
   */
  selectStats(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT p.id AS player_id,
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
         WHERE p.league_id = ? AND l.owner_user_id = ? AND p.kind = 'regular'
         GROUP BY p.id
         ORDER BY p.position, p.id`
      )
      .bind(leagueId, ownerUserId);
  }

  /**
   * Mean per regular player over the rounds that have a grade, rounded half up in integer tenths:
   * (2 * sum + n) / (2 * n) with integer division. Best average first, then by name.
   */
  selectAverages(leagueId: string, ownerUserId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT s.league_player_id AS player_id,
                (2 * SUM(s.value_tenths) + COUNT(*)) / (2 * COUNT(*)) AS average_tenths,
                COUNT(*) AS rounds
         FROM league_round_scores s
         JOIN league_rounds r ON r.id = s.round_id
         JOIN leagues l ON l.id = r.league_id
         JOIN league_players p ON p.id = s.league_player_id
         WHERE r.league_id = ? AND l.owner_user_id = ? AND p.kind = 'regular'
         GROUP BY s.league_player_id, p.name
         ORDER BY average_tenths DESC, p.name COLLATE NOCASE`
      )
      .bind(leagueId, ownerUserId);
  }
}

const toJson = (scores: LeagueScoreInput[]): string =>
  JSON.stringify(
    scores.map((s) => ({ p: s.playerId, v: s.valueTenths, g: s.goals, a: s.assists }))
  );
