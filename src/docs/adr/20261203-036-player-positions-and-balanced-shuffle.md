# Player positions and a role-balanced shuffle

* Status: accepted (the shuffle now runs per group of two teams: see ADR 20261204-039)
* Date: 2026-12-03
* Branch/PR: feat/fm-205

## Context and Problem Statement

Shuffling a roster at random can give one team four attackers and no defender. The host fixes it by hand or shuffles again. Each player can get an optional position, and the shuffle should spread each position evenly across the teams without changing team sizes or the priority rule (ADRs 20261201-032 and 20261201-033). Several choices follow: the field name, the set of positions, how the position is changed after a player is added, how the shuffle balances, and whether the game page can edit it.

## Decision Drivers

* `position` already means list order in `room_players` and `game_players`
* A shuffle with no positions set must behave as it does today
* Teams must differ by at most one player per position whenever team sizes allow it
* Writes stay one guarded statement, because D1 has no transactions (ADR 20261129-021)
* The existing priority toggle and its tests stay as they are
* The sort already runs on the API through the shared `sortTeams`

## Considered Options

* Name: `role` or `position`
* Position values: three fixed optional roles, or a free-text or configurable list
* Change route: a dedicated `PUT .../role`, extending the priority `PATCH`, or one generic `PATCH`
* Balancing: greedy least-filled team per role, or round-robin per role

## Decision Outcome

Chosen options:

* **`role` everywhere** in code, database and API. `position` stays list order.
* **Three fixed roles**, `defender`, `midfielder` and `attacker`, stored in a nullable `role` column with a CHECK constraint on `room_players` and `game_players` (migration 0007, no backfill). Absent or null means no role.
* **A dedicated route** per resource, `PUT /rooms/:roomId/players/:playerId/role` and the same under games, with body `{ role: <value> | null }` validated by a shared zod schema. Extending the priority `PATCH` would make a body-less call mean toggle and a call with a body mean set. A generic `PATCH` for both fields would rewrite the priority flow and its tests.
* **Greedy least-filled balancing.** After the priority rule runs, the other players are grouped by role (defender, midfielder, attacker), each group is shuffled, and every player goes to the team that still has room and holds the fewest players of that role. Ties go to the team with the most places left, then to a random one. Priority players already placed count toward the balance, and players with no role fill the places that are left. Round-robin per role only keeps the one-apart rule when every team has the same capacity. Greedy handles uneven sizes, such as 9 players in 2 teams or teams of a fixed size.
* **The role is editable on the game page** as well as in the waiting room, with the same card and picker, so a host can fix a position after the game starts and shuffle again.

### Positive Consequences

* Old rooms and games keep working: the column is nullable and the sort is unchanged without roles.
* Each role differs by at most one between teams in every case except the one below.
* The priority toggle, its route and its tests are untouched.

### Negative Consequences

* Priority players fill the first two teams before roles are considered, so when many of them share a role, other teams can end up short of it. Placing the priority players by role first keeps the first two teams balanced with each other, but cannot help the teams after them.
* The role route adds two small routes and two small repository methods that mirror `setPriority`.
* The web copy of the sorter in `apps/web/src/utils/teamSorter.ts` is not used and was not changed.

## Pros and Cons of the Options

### `role` or `position`

* Good, because `role` does not collide with list order.
* Bad, because the UI says "Posição", so the word differs between the code and the screen.

### Fixed roles or a configurable list

* Good, because three fixed roles need no settings screen and keep the CHECK constraint simple.
* Bad, because goalkeepers, wingers and formations are out of scope and need a later migration.

### Dedicated route, extended `PATCH` or generic `PATCH`

* Good (dedicated), because the intent is explicit and the existing flow stays as it is.
* Bad (dedicated), because it adds routes instead of reusing one.

### Greedy or round-robin

* Good (greedy), because the invariant holds for uneven team sizes and for roles placed after the priority players.
* Bad (greedy), because the result depends on the order the roles are placed in, which is fixed to defender, midfielder, attacker.
