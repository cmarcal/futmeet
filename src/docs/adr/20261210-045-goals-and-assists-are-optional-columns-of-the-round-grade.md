# Goals and assists are optional columns of the round grade

* Status: accepted
* Date: 2026-12-10
* Branch/PR: feat/league-goals-assists (issue #294, epic #298)

## Context and Problem Statement

ADR 20261207-042 stores one result per regular player per round: a grade in tenths, typed by the owner. The owner now wants goals and assists too, to rank top scorers and assisters and to put them on a shareable card. ADR 042 says "no team score", and the owner confirmed it: teams are drawn at random every round (a player may be tired, hurt or absent), so wins, draws, losses and clean sheets mean nothing and are not built. Where do goals and assists live, and what does "not recorded" mean for rounds graded before this change?

## Decision Drivers

* Stats belong to the roster player, never to a team (ADR 042).
* Rounds graded before this change have no goals data; they must not count as "0 goals".
* The owner types everything after the match; the grade stays the only required value.
* A grade write is one guarded `db.batch` (ADR 20261129-021); no extra pre-check reads.
* Same lock as grades: only the newest round is editable, so a shared ranking or card cannot change afterwards.
* No new feature flag: the owner decided the league features stay behind `league` (and `league-scores` for anything written with a grade).

## Considered Options

* **A. Nullable `goals` and `assists` columns on `league_round_scores`.** One row per player per round keeps holding everything the owner types.
* **B. A separate `league_round_stats` table.** Its own rows and its own write route.
* **C. Goals and assists per team or per match event.** A table of events (who scored, who assisted).

## Decision Outcome

Chosen option: **A, nullable columns on the existing row**, because it reuses the eligibility check, the newest-round lock, the cascade and the single-batch write that grades already have, and NULL says "not recorded" without a backfill.

* Migration `0017` adds `goals INTEGER CHECK (goals IS NULL OR goals >= 0)` and the same for `assists`. NULL means "not recorded"; 0 means "recorded, none".
* A player must have a grade to have goals or assists, because the row exists only with a grade. A null grade deletes the row, goals and assists included. The API rejects goals or assists sent with a null grade.
* The write entry carries the full state of the player's row: `{ playerId, valueTenths, goals, assists }`, the last two defaulting to null. The web sends only the rows that changed.
* Goalkeepers are ordinary regular players here: same columns, no special stat.
* Aggregates (top scorer, top assister, goals per game, attendance) are computed on read in the next slice; goals per game divides only by rounds where goals is not NULL, attendance uses `league_round_players` and needs no new data.
* Option B was rejected: a second table and route for the same eligibility rules and the same lock, with no gain. Option C was rejected: events need a team or minute model, and the owner does not want that data entry.

### Consequences

* Good: one write path, old rounds stay valid, no team data anywhere.
* Bad: a player the owner does not grade cannot receive goals. Accepted: the owner grades everyone who played, and a blank grade already means "not evaluated".
