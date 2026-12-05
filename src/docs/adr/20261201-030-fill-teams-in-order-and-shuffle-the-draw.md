# Fill teams to the chosen size in order and shuffle every draw

* Status: accepted (the priority players are no longer spread over the teams: see ADR 20261201-031; the consequence that the list order is ignored is superseded by ADR 20261204-039)
* Date: 2026-12-01
* Branch/PR: fix/sequential-team-fill

## Context and Problem Statement

The game page lets the user choose the players per team, and shows "16 jogadores, 3 times: 1 time de 6 e 2 de 5". Users expect teams of 6 until the players run out, with the rest in the last team (6, 6 and 4). Separately, "Sortear de novo" changed nothing: the sorter dealt players round-robin in list order and never shuffled, so the same list always gave the same teams. How does the server learn the chosen team size, and how does a re-draw produce a different result?

## Decision Drivers

* The result must match the sentence the page shows before the draw.
* The server stores only `teamCount`; the team size is a per-browser choice (ADR 025 era hook `usePlayersPerTeam`).
* No database migration for a display preference, and old clients must keep working.
* A re-draw has to change the teams, while starred players stay spread across the teams.
* The sentence and the draw must use one size calculation.

## Considered Options

* Store `players_per_team` on the game (migration, new endpoint field).
* Send `playersPerTeam` as an optional query on the sort request.
* Derive the team size on the server as `ceil(players / teamCount)`.
* Keep the list order as the deal order and add a separate shuffle button.
* Shuffle inside the draw.

## Decision Outcome

Chosen options: **an optional `playersPerTeam` query on `POST /games/:gameId/sort`** and **shuffling the priority and regular groups inside `sortTeams`**, with one `getTeamSizes` in `@futmeet/shared`.

* `getTeamSizes(players, teams, playersPerTeam?)`: when `ceil(players / playersPerTeam) === teams` the teams fill in order (the last gets the remainder); otherwise the split is even, as before. The check keeps a stale or too small team count from leaving a team empty.
* `sortTeams` shuffles each group with `crypto.getRandomValues` (injectable for tests), deals priority players first and skips a team that has reached its size.
* The web sends the stepper value when sorting and when sorting again (read from the same local storage key as the stepper), and `describeTeamSplit` uses `getTeamSizes`.

### Positive Consequences

* The page sentence and the draw cannot disagree.
* No migration; a request without the query behaves like before, apart from the shuffle.
* "Sortear de novo" gives a new result.

### Negative Consequences

* The order of the list no longer influences the teams, so dragging players to reorder them has no effect on the draw.
* A last team can have a single player (13 players, 6 per team: 6, 6 and 1). That follows the rule of filling a team before opening another.
* The team size is still per browser. A second device that sorts with a different stepper value gets a different split. Persisting it on the game would fix that, at the cost of a migration.

## Pros and Cons of the Options

### Store the team size on the game

* Good: every device agrees.
* Bad: migration and API change for a preference the app treats as local so far.

### Optional query on the sort request

* Good: small, backward compatible, no storage.
* Bad: the value is per request, so devices can disagree.

### Derive the size from the team count

* Good: no new input.
* Bad: gives 5, 5 and 3 for 13 players at 6 per team, not the 6, 6 and 1 the page announces.

### Separate shuffle button

* Good: keeps the list order meaningful.
* Bad: the sort button would not draw, and users would not find it.
