# The league is a separate aggregate that opens ordinary rooms

* Status: accepted
* Date: 2026-12-07
* Branch/PR: docs/adr-league (issue #197)

## Context and Problem Statement

Issue #197 wants a group that keeps its players, its history and, later, grades, averages, a rating-balanced draw and a weekly vote. ADR 20261207-041 gave the project an optional signed-in owner (Google, anonymous use unchanged), so the group now has something to hang on to. The open question is where the persistent state lives.

Today a room is a stateless, link-based list. It has no owner, player names are free text and not unique, and anyone with the link can edit or remove any row (ADR 20261204-038). The draw follows the list order (ADR 20261204-039). Every history feature needs a stable player identity across weeks and owner-only writes, which is the opposite of how a room behaves. How do we add persistent groups without changing how rooms work for the people who use them today?

## Decision Drivers

* Anonymous rooms, the room link and the draw must behave exactly as today (ADRs 038 and 039).
* A room stays alone: it never knows whether it has an owner, a league or a series. Anything that needs that knowledge lives outside the room.
* A player needs a stable id across weeks, or an average per player cannot exist.
* History and grades must be writable only by the owner, while guests keep editing the room list.
* The module dependency must be one-way: the new code may use rooms, the room module must not learn about the new code (`api-hono-module`: cross-module imports go through `@modules/...`, no cycles).
* Every phase ships behind its own feature flag, off by default (ADR 20261205-040), and can be abandoned without a migration on `rooms`.
* Cloudflare free plan: one round is a few dozen D1 writes (ADR 20261129-024).
* Store as little personal data as possible: first names typed by the owner, no email, no Google profile (ADR 041).
* Services do no pre-check reads and repositories write with one guarded statement or one `db.batch` (ADR 20261129-021).

## Considered Options

* **A. Keep the room as it is and add a neutral "copy this room" action.** Any room, owned by nobody, can be copied into a new one for next week. No owner, no series, no login.
* **B. A separate league aggregate that opens ordinary rooms.** The league owns the roster and history and creates a normal room for each round.
* **C. A parallel league flow with its own list and draw UI.**

Ruled out by the drivers, not evaluated further: any design that puts an owner, a series or a group on the room itself (`rooms.owner_user_id`, `rooms.series_id`, `rooms.group_id`). A room stays alone, so what needs to know about owners and groups lives outside it.

## Decision Outcome

Chosen option: **B, a separate league aggregate that opens ordinary rooms**, because it is the only option that gives every player a stable id and owner-only history while the room stays alone and the dependency points one way (league to room).

* **New module `apps/api/src/modules/league`** (Route, Controller, Service, Repository, Query) with its own tables. The UI word is "Liga"; code uses `league`.
* **The room module does not change.** The league module declares a small `RoomPort` (`createRoomWithPlayers`) that `composition.ts` implements with the existing `RoomService`. `modules/room` never imports `modules/league`; a test keeps it that way.
* **A round is an ordinary room.** "Nova rodada" copies the regular players, plus any rotating players the owner picks for that round, into a new room (names, positions and the roster order, which ADR 039 uses) and records the link in `league_rounds`. Guests get the same link and the same open behaviour as today. The owner starts the match and the draw with the existing flow.
* **Stable identity lives in the roster.** `league_players` has uuid ids. `league_round_players` links each roster player to the `room_players` row created for that round, so later stats attach to the roster id and never to a name.
* **Owner-only.** Every league route needs a valid `fm_auth` session (ADR 041). The owner is `leagues.owner_user_id`. A league that is not yours answers 404, not 403, so its existence is not revealed. The `Origin` check from ADR 041 applies to writes. Co-owners are wanted but switched off in the MVP: the "may this user manage the league" check is one repository query, so a later `league_admins` table adds co-owners without changing the tables below.
* **Feature flag `league`**, off by default, for this first slice. Every league route answers 404 while it is off. Later phases get their own flags (for example `league-history`, `league-grades`, `league-balanced-draw`, `league-vote`) and their own ADRs when they decide something.
* **All rooms stay public.** A league round creates an ordinary public room, exactly like today. The only change to the room is a neutral column `rooms.visibility` with the values `public` and `private`, default `public`, added in its own migration (`0012`). Nothing may set `private` yet: the shared schema, the routes and the scripts accept only `public`, and a test proves that no endpoint can force `private`. What a private room means and how it is enforced is deferred to its own ADR. The direction sketched for it keeps the room alone: a key that the league derives and the room checks through a small port, so the room never learns who created it.
* **Name: "Liga"**, a UI string only. Code, routes and tables say `league`.
* **A result is one number per player per round**, a number from 0 to 10 with one decimal, like 7.5 (stored as an `INTEGER` in tenths with `CHECK (value_tenths BETWEEN 0 AND 100)`, so there is no floating-point drift). Scores belong to players in the league and never to teams: there is no team score. Only regular players can receive a value. A player belongs to a league only because the owner put them in the roster, a weak link that the player never confirms, and that is accepted. The "best player of the week" is the highest value of that round and a player's rating is the average of their values, both computed on read. A player with no row for a round did not play or was not graded, and counts as nothing, never as zero. The API is stricter than the paragraph above: only a regular player with a row in `league_round_players` for that round can receive a value (`PUT /:id/rounds/:roundId/scores`, behind the `league-scores` flag), so a rotating player who played the round cannot be graded.
* **League details.** A league carries the same optional details as a room, except the date: place, map link, usual time, cost per player and maximum players (`leagues.place_name`, `map_url`, `play_time`, `cost_per_player_cents`, `max_players`, with the same checks as the room columns). The owner sets them when creating the league or later (`PATCH /api/v1/leagues/:id`, which also renames it). When a round opens its room, `RoomPort.createRoomWithPlayers` receives these details and the room batch writes them with the room; the date stays empty until the host sets it in the room, as today. The room module still does not know a league exists: it only receives details to store, like any other creation request.
* **Two kinds of league player.** `league_players.kind` is `regular` (default) or `rotating`. The owner creates the league with its regular players as plain text, one name per line, and can add more, rename them or change a player's kind at any time. A rotating player is someone who plays now and then or does not want to commit: they stay in the league but are not copied into a round automatically, and the owner ticks them when creating a round. Only regular players can receive a value, so only they have an average and can be best of the week; a rotating player has no rating, and the balanced draw treats them as neutral. A regular player who stops committing becomes rotating and keeps their history. There are no invitations and no contact data: a player is only a name the owner typed. Names are unique in a league, ignoring case, because values attach to them; the owner writes "Lucas S." to tell two Lucas apart.
* **Nobody votes in the app.** Friends agree on the values among themselves, outside the site, and the owner types the final number for each player. Personal vote links are not planned; they can come later if the group asks for them.
* **Retention.** History is kept for at least one year, and in practice until the owner deletes it: there is no automatic purge. One year of a 14-player weekly league is about 730 score rows, far below any D1 limit. Deleting a league removes everything in it (cascade). There is no export: history is shown on the league page only.
* **Routes of the first slice**, under `/api/v1/leagues`: `POST /` (the name, optional details and an optional list of regular player names, in one batch), `PATCH /:id` (rename and edit the details), `GET /` (mine), `GET /:id`, `POST /:id/players` (name and kind), `PATCH /:id/players/:playerId` (name, kind, position), `DELETE /:id/players/:playerId`, `POST /:id/rounds` (optionally the rotating players to include), `GET /:id/rounds`. The two creating routes use the existing `create` rate limit, because a round creates a room.
* **Writes.** `POST /:id/rounds` reads the roster inside the owner check (one query that returns nothing for a non-owner), asks the room module for a room in one batch, then records the round in one batch (`league_rounds` plus `league_round_players`). The round number is `MAX + 1` inside the guarded insert, and `UNIQUE (league_id, round_number)` rejects a race. If the second batch fails there is an unreferenced room, which is the same as any room abandoned today, so no cleanup is needed.
* **Deleting.** `leagues.owner_user_id` and every league child use `ON DELETE CASCADE`, so removing a user (when that feature exists), a league or a roster player removes their league data. Rooms are never cascaded: they stay anonymous and are not deleted by the app.
* **The draw stays in `@futmeet/shared`.** A rating-balanced mode, when it comes, is an opt-in parameter with its own ADR. It does not change ADR 039's default.

### Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Owner as Owner (signed in)
    participant Web as Web app
    participant API as API /api/v1/leagues
    participant League as League module
    participant Room as Room module (unchanged)
    participant D1 as D1
    actor Guest as Friend (no account)

    Note over Owner,D1: Sign-in is ADR 041. Every league route answers 404 while the flag league is off.

    Owner->>Web: Minhas ligas, create a league with its regular players
    Web->>API: POST /leagues with the name and the regular player names
    API->>League: create(userId from fm_auth, name)
    League->>D1: INSERT leagues with owner_user_id
    API-->>Web: 201 with the league id

    Owner->>Web: add more players, regular or rotating
    Web->>API: POST /leagues/:id/players
    League->>D1: INSERT league_players, guarded by the owner

    Owner->>Web: Nova rodada
    Web->>API: POST /leagues/:id/rounds
    API->>League: createRound(userId, leagueId)
    League->>D1: SELECT the regular players and the chosen rotating ones WHERE the league belongs to userId
    alt not the owner, or no such league
        API-->>Web: 404
    else owner
        League->>Room: createRoomWithPlayers(players)
        Room->>D1: batch INSERT rooms and room_players
        Room-->>League: roomId and the room_player ids
        League->>D1: batch INSERT league_rounds and league_round_players
        API-->>Web: 201 with roundId and roomId
    end
    Web->>Owner: opens /waiting-room/:roomId, an ordinary room

    Owner->>Guest: shares the room link
    Guest->>Web: opens the room, adds or removes names (ADR 038, unchanged)
    Owner->>Web: starts the match with the existing draw

    Note over Owner,D1: Later phases, each behind its own flag: the owner types one value per player, averages and best of the week, rating-balanced draw
```

### Database

First slice. `users`, `rooms` and `room_players` already exist. Migration `0012` adds one column to `rooms`, `visibility`; migration `0013` adds the four `league_*` tables. The guarded constraints follow the existing tables.

```mermaid
erDiagram
    users ||--o{ leagues : owns
    leagues ||--o{ league_players : "has roster"
    leagues ||--o{ league_rounds : "has rounds"
    league_rounds ||--|| rooms : opens
    league_rounds ||--o{ league_round_players : lists
    league_players ||--o{ league_round_players : "plays as"
    league_round_players }o--o| room_players : "linked row"
    rooms ||--o{ room_players : has

    users {
        TEXT id PK "uuid, ADR 041"
        TEXT provider
        TEXT subject
    }
    rooms {
        TEXT id PK "nanoid, 21 chars"
        TEXT visibility "public or private, default public, migration 0012"
    }
    leagues {
        TEXT id PK "nanoid, 21 chars"
        TEXT owner_user_id FK "users.id, ON DELETE CASCADE"
        TEXT name "1 to 60 chars"
        TEXT place_name "optional, 1 to 100 chars"
        TEXT map_url "optional, 1 to 500 chars"
        TEXT play_time "optional, HH:MM, usual start time"
        INTEGER cost_per_player_cents "optional, 0 or more"
        INTEGER max_players "optional, same range as rooms"
        TEXT created_at
    }
    league_players {
        TEXT id PK "uuid"
        TEXT league_id FK "ON DELETE CASCADE"
        TEXT name "1 to 50 chars, UNIQUE with league_id, ignoring case"
        TEXT role "goalkeeper, defender, midfielder, attacker or NULL"
        INTEGER position "roster order, UNIQUE with league_id"
        TEXT kind "regular or rotating, default regular"
        TEXT created_at
    }
    league_rounds {
        TEXT id PK "nanoid, 21 chars"
        TEXT league_id FK "ON DELETE CASCADE"
        TEXT room_id FK "rooms.id, UNIQUE"
        INTEGER round_number "UNIQUE with league_id"
        TEXT created_at
    }
    league_round_players {
        TEXT round_id PK "FK, ON DELETE CASCADE"
        TEXT league_player_id PK "FK, ON DELETE CASCADE"
        TEXT room_player_id FK "room_players.id, ON DELETE SET NULL"
    }
```

Notes on the tables:

* `league_players.kind` replaces a separate active flag: a regular who stops committing becomes `rotating` and keeps every past round. Deleting the row (the owner's way to erase a person) cascades. `UNIQUE (league_id, name COLLATE NOCASE)` keeps names unambiguous.
* `league_rounds` stores no date. The play date, place and cost stay on the room (ADR 20261202-035), so there is one source of truth.
* `league_round_players.room_player_id` becomes `NULL` if a guest removes their row in the room (ADR 038). The room list is therefore not authoritative for attendance; the owner confirms who played when results are recorded (later phase).
* `rooms.visibility` is `TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private'))`. Every existing and new room is `public`, and nothing in the application can write `private` yet.
* Indexes: `league_players (league_id, position)` (unique), `league_rounds (league_id, round_number)` (unique), `league_rounds (room_id)` (unique), `leagues (owner_user_id)`.

Planned later, each with its own migration and flag, shown only to prove the model grows without touching rooms: `league_round_scores (round_id, league_player_id, value_tenths)` with a primary key on both ids and a check of 0 to 100, entered by the owner after the room's match and accepted only for regular players (the guarded insert checks `kind = 'regular'`), and `league_admins (league_id, user_id)` for co-owners.

### Modules

```mermaid
flowchart LR
    Web["Web app"] -->|"/api/v1/leagues"| LeagueRoutes["League routes"]
    Web -->|"/api/v1/rooms, unchanged"| RoomRoutes["Room routes"]
    subgraph API["API, one Worker"]
        LeagueRoutes --> LeagueService["League service"]
        LeagueService --> LeagueRepo["League repository"]
        LeagueService -->|"RoomPort"| RoomService["Room service"]
        RoomRoutes --> RoomService
        RoomService --> RoomRepo["Room repository"]
    end
    LeagueRepo --> D1[("D1")]
    RoomRepo --> D1
```

The arrow from the league to the room exists; there is no arrow back.

### Positive Consequences

* Anonymous rooms, guests, ADR 038 and ADR 039 behave exactly as today; the room module and the `rooms` table do not change.
* The dependency is one-way and checkable by a test.
* Roster ids give every later statistic a stable identity.
* Each phase has its own flag and migration, so a phase can be dropped without undoing the others.
* Owner-only writes protect history without taking editing away from guests.

### Negative Consequences

* Two concepts to explain: a room (open, one match) and a league (owned, many matches). The league page only leads to a normal room, so guests never meet the new concept.
* Names are copied from the roster into each room, so the same person exists in two places until a result links them.
* A failure between the room batch and the round batch leaves an unreferenced room. It is harmless, but it exists.
* The room list is not authoritative for attendance, so history needs the owner to confirm who played.
* The owner ticks the rotating players by hand on every round.
* The league details are copied into each round's room at creation. Changing them later does not change rooms that already exist.
* One owner in the MVP; co-owners come later and need a small authorization change.
* A `visibility` column exists that nothing can set to `private` yet, so it is unused until its own ADR.

## Pros and Cons of the Options

### A. Keep the room as it is and add a copy action

* Good, because it needs no new tables and no login, and the room stays alone.
* Good, because every host benefits, anonymous or not, and it can ship later whatever happens to the league.
* Bad, because a copy is an unrelated room: there is no stable player identity, so no history, no averages and no rating for the draw.
* Bad, because nobody owns anything, so nothing can be protected from the people holding the link.

### B. A separate league aggregate that opens ordinary rooms

* Good, because nothing existing changes and the dependency is one-way.
* Good, because guests reuse the room, the RSVP list, sharing and the draw.
* Bad, because there are two concepts and a roster copy per round.

### C. A parallel league flow with its own list and draw UI

* Good, because it has total freedom of design.
* Bad, because it duplicates the waiting room, the RSVP behaviour, sharing and the draw, so two UIs drift apart.

## Decided with the owner

* The name is "Liga".
* Co-owners are wanted, but off in the MVP.
* A result is one number from 0 to 10 with one decimal per player per round, typed by the owner; voting happens outside the app. Averages are decimals computed on read.
* History is kept for at least one year, with no automatic purge, and there is no export: it is shown on the league page only.
* Scores belong to players in the league, never to teams. A player is tied to a league only through the owner's roster, an unconfirmed link.
* League players are regular or rotating. Regulars are copied into every round and are the only ones who receive a value; rotating players are picked per round. There are no invitations of any kind, only names.
* All rooms stay public. The `public` and `private` values exist in the database, but nothing can set `private` yet.

## Open Questions

Not decided here, each for its own issue or ADR:

* How co-owners are invited and when they are switched on.
* How private rooms work and are enforced: what to hide, from whom.

## References

* Issue #197, ADRs 20261204-038, 20261204-039, 20261207-041.
* C4 diagrams: the FutMeet Guide artifact, topic "League (proposed)" (owner link): https://claude.ai/artifact/AWtWocsXZ69z7HKnZzLvRh
