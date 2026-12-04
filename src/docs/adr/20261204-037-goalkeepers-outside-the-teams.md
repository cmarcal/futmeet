# Goalkeepers outside the teams

* Status: accepted
* Date: 2026-12-04
* Branch/PR: feat/add-goalkeeper-position

## Context and Problem Statement

Pickup games usually have one or two players who stay in goal and do not rotate into the teams. The host wants to mark those players, keep them out of the shuffle, and not count them when the team sizes are worked out. ADR 20261203-036 added the optional `role` of a player. Goalkeeper could be a fifth role in the same column, or something separate. Either way, three things need an answer: where goalkeepers show up, how the database check is widened, and which icon is used.

## Decision Drivers

* The shuffle and the team sizes must only see the players who are placed in a team
* Writes stay one guarded statement, and migrations are forward-only (ADR 20261129-021)
* SQLite cannot change a CHECK constraint in place
* `team_players.game_player_id` references `game_players` and has no ON DELETE action
* lucide-react has no goalkeeper glove

## Considered Options

* Storage: a new `goalkeeper` value in the `role` column, or a separate boolean column
* Where goalkeepers appear: inside a team, in a list of their own outside every team, or only in the player list
* Widening the CHECK: rebuild the two player tables, or drop the CHECK
* Icon: a custom SVG component, or the closest Lucide icon

## Decision Outcome

Chosen options:

* **`goalkeeper` is a value of `role`.** It goes first in `PLAYER_ROLES`. The role routes, the shared zod schema and the web selector already handle a role, so goalkeeper needs no new route or column. A player is a goalkeeper or has one of the other roles, never both.
* **Goalkeepers are in no team.** `sortTeams` drops them before it works out the team sizes, so the sizes, the priority rule and the role balance only see the other players. They are never inserted into `team_players`. They stay in `game_players` with their role, so the game page can list and edit them. The priority flag of a goalkeeper is kept but ignored by the sort.
* **Goalkeepers have their own list.** The results page shows a "Goleiros" block after the team cards, and the shared result text adds a `*Goleiros*` block. The totals ("N jogadores", the team split, the waiting room minimum of two players) leave goalkeepers out, and a separate count shows how many there are.
* **The CHECK is widened by rebuilding the tables.** Migration 0008 creates `room_players_new` and `game_players_new` with the four-value CHECK, copies every row, drops the old table, renames the new one and recreates the indexes. Dropping `game_players` while `team_players` rows point at it fails the foreign key check, and `defer_foreign_keys` does not help because the rows added back to the new table are not matched against the earlier violations. The migration copies `team_players` to a backup table, empties it, rebuilds, and puts the rows back after the rename. The foreign key is declared by table name, so it points at the rebuilt table.
* **A custom `GoalkeeperGloveIcon`.** It follows the Lucide conventions (24px grid, stroke only, `currentColor`, same `size` and `strokeWidth` props) and is decorative, like `WhatsAppIcon`.

### Positive Consequences

* No new route, column or API field. Old rooms and games keep their roles.
* The shuffle keeps its rules for the players who are placed.
* The unused web copy of the sorter was not touched.

### Negative Consequences

* The rebuild rewrites two tables, so a large database copies every row once. Rooms here are small.
* A player who becomes a goalkeeper after a shuffle stays in the stored team until the next shuffle. The result page tags the player GOL, and shuffling again moves the player out.
* The migration briefly holds the `team_players` rows in a backup table, so it must run as one unit. D1 applies a migration file in one go.

## Pros and Cons of the Options

### A role value or a boolean column

* Good (role value), because every existing path already carries a role.
* Bad (role value), because a goalkeeper cannot also be a defender, midfielder or attacker.

### Inside a team, a separate list or only the player list

* Good (separate list), because the host sees who is in goal without the teams counting them.
* Bad (inside a team), because the sizes and the role balance would need special cases.

### Rebuild the tables or drop the CHECK

* Good (rebuild), because the database keeps rejecting unknown roles.
* Bad (rebuild), because it is more SQL than an `ALTER TABLE`.

### Custom SVG or a Lucide icon

* Good (custom), because the glove is what players recognize.
* Bad (custom), because the glyph is ours to maintain.
