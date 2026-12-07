# The league is a separate aggregate that opens ordinary rooms

* Status: proposed
* Date: 2026-12-07
* Branch/PR: docs/adr-league (issue #197)

## Context and Problem Statement

Issue #197 wants a group that keeps its players, its history and, later, grades, averages, a rating-balanced draw and a weekly vote. ADR 20261207-041 gave the project an optional signed-in owner (Google, anonymous use unchanged), so the group now has something to hang on to. The open question is where the persistent state lives.

Today a room is a stateless, link-based list. It has no owner, player names are free text and not unique, and anyone with the link can edit or remove any row (ADR 20261204-038). The draw follows the list order (ADR 20261204-039). Every history feature needs a stable player identity across weeks and owner-only writes, which is the opposite of how a room behaves. How do we add persistent groups without changing how rooms work for the people who use them today?

## Decision Drivers

* Anonymous rooms, the room link and the draw must behave exactly as today (ADRs 038 and 039).
* A player needs a stable id across weeks, or an average per player cannot exist.
* History and grades must be writable only by the owner, while guests keep editing the room list.
* The module dependency must be one-way: the new code may use rooms, the room module must not learn about the new code (`api-hono-module`: cross-module imports go through `@modules/...`, no cycles).
* Every phase ships behind its own feature flag, off by default (ADR 20261205-040), and can be abandoned without a migration on `rooms`.
* Cloudflare free plan: one round is a few dozen D1 writes (ADR 20261129-024).
* Store as little personal data as possible: first names typed by the owner, no email, no Google profile (ADR 041).
* Services do no pre-check reads and repositories write with one guarded statement or one `db.batch` (ADR 20261129-021).

## Considered Options

* **A. Evolve the room in place.** Add `owner_user_id` and a series to `rooms`.
* **B. A separate league aggregate that opens ordinary rooms.** The league owns the roster and history and creates a normal room for each round.
* **C. A group table that rooms reference.** Add `rooms.group_id`.
* **D. A parallel league flow with its own list and draw UI.**

## Decision Outcome

Chosen option: **B, a separate league aggregate that opens ordinary rooms**, because it is the only option where anonymous rooms stay untouched and the dependency points one way (league to room), while the roster still gives every player a stable id.

* **New module `apps/api/src/modules/league`** (Route, Controller, Service, Repository, Query) with its own tables. The UI word is "Liga"; code uses `league`.
* **The room module does not change.** The league module declares a small `RoomPort` (`createRoomWithPlayers`) that `composition.ts` implements with the existing `RoomService`. `modules/room` never imports `modules/league`; a test keeps it that way.
* **A round is an ordinary room.** "Nova rodada" copies the roster into a new room (names, positions and the roster order, which ADR 039 uses) and records the link in `league_rounds`. Guests get the same link and the same open behaviour as today. The owner starts the match and the draw with the existing flow.
* **Stable identity lives in the roster.** `league_players` has uuid ids. `league_round_players` links each roster player to the `room_players` row created for that round, so later stats attach to the roster id and never to a name.
* **Owner-only.** Every league route needs a valid `fm_auth` session (ADR 041). The owner is `leagues.owner_user_id`. A league that is not yours answers 404, not 403, so its existence is not revealed. The `Origin` check from ADR 041 applies to writes. No co-owners in v1.
* **Feature flag `league`**, off by default, for this first slice. Every league route answers 404 while it is off. Later phases get their own flags (for example `league-history`, `league-grades`, `league-balanced-draw`, `league-vote`) and their own ADRs when they decide something.
* **Routes of the first slice**, under `/api/v1/leagues`: `POST /`, `GET /` (mine), `GET /:id`, `POST /:id/players`, `PATCH /:id/players/:playerId`, `DELETE /:id/players/:playerId`, `POST /:id/rounds`, `GET /:id/rounds`. The two creating routes use the existing `create` rate limit, because a round creates a room.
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

    Owner->>Web: Minhas ligas, create a league
    Web->>API: POST /leagues with the name
    API->>League: create(userId from fm_auth, name)
    League->>D1: INSERT leagues with owner_user_id
    API-->>Web: 201 with the league id

    Owner->>Web: add the roster
    Web->>API: POST /leagues/:id/players
    League->>D1: INSERT league_players, guarded by the owner

    Owner->>Web: Nova rodada
    Web->>API: POST /leagues/:id/rounds
    API->>League: createRound(userId, leagueId)
    League->>D1: SELECT roster WHERE the league belongs to userId
    alt not the owner, or no such league
        API-->>Web: 404
    else owner
        League->>Room: createRoomWithPlayers(roster)
        Room->>D1: batch INSERT rooms and room_players
        Room-->>League: roomId and the room_player ids
        League->>D1: batch INSERT league_rounds and league_round_players
        API-->>Web: 201 with roundId and roomId
    end
    Web->>Owner: opens /waiting-room/:roomId, an ordinary room

    Owner->>Guest: shares the room link
    Guest->>Web: opens the room, adds or removes names (ADR 038, unchanged)
    Owner->>Web: starts the match with the existing draw

    Note over Owner,D1: Later phases, each behind its own flag: results, grades, averages, rating-balanced draw, vote by personal links
```

### Database

First slice. `users`, `rooms` and `room_players` already exist; only the four `league_*` tables are new (migration `0012`). The guarded constraints follow the existing tables.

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
    leagues {
        TEXT id PK "nanoid, 21 chars"
        TEXT owner_user_id FK "users.id, ON DELETE CASCADE"
        TEXT name "1 to 60 chars"
        TEXT created_at
    }
    league_players {
        TEXT id PK "uuid"
        TEXT league_id FK "ON DELETE CASCADE"
        TEXT name "1 to 50 chars"
        TEXT role "goalkeeper, defender, midfielder, attacker or NULL"
        INTEGER position "roster order, UNIQUE with league_id"
        INTEGER active "0 or 1, default 1"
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

* `league_players.active` lets a player leave next week's copy without losing past rounds. Deleting the row (the owner's way to erase a person) cascades.
* `league_rounds` stores no date. The play date, place and cost stay on the room (ADR 20261202-035), so there is one source of truth.
* `league_round_players.room_player_id` becomes `NULL` if a guest removes their row in the room (ADR 038). The room list is therefore not authoritative for attendance; the owner confirms who played when results are recorded (later phase).
* Indexes: `league_players (league_id, position)` (unique), `league_rounds (league_id, round_number)` (unique), `league_rounds (room_id)` (unique), `leagues (owner_user_id)`.

Planned later, each with its own migration and flag, shown only to prove the model grows without touching rooms: attendance and result per round, grades per player per round (0 to 10, entered by the owner first), vote links per roster player (an unguessable token per player and round, stored as a hash).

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
* Single owner: no co-organizers in v1.

## Pros and Cons of the Options

### A. Evolve the room in place

* Good, because it needs the fewest tables.
* Bad, because the room module learns about owners while ADR 038 says anyone with the link edits everything, so two rules fight in one module.
* Bad, because it changes a hot table and the anonymous flow with it, and the flag cannot isolate a column.

### B. A separate league aggregate that opens ordinary rooms

* Good, because nothing existing changes and the dependency is one-way.
* Good, because guests reuse the room, the RSVP list, sharing and the draw.
* Bad, because there are two concepts and a roster copy per round.

### C. A group table that rooms reference

* Good, because "rooms of a group" is a plain join.
* Bad, because the room module depends on groups, which inverts the dependency.
* Bad, because every anonymous room carries a nullable `group_id` and a migration on `rooms`.

### D. A parallel league flow with its own list and draw UI

* Good, because it has total freedom of design.
* Bad, because it duplicates the waiting room, the RSVP behaviour, sharing and the draw, so two UIs drift apart.

## Open Questions

Not decided here, each for its own issue or ADR:

* Is "Liga" the final name, or "Racha" or "Grupo"? It is a UI string only.
* Do leagues need co-owners?
* What counts as a result: a score, or only grades?
* Who grades, and how are guests identified for the weekly vote (personal links are the current idea).
* Retention: how long history is kept, and an export or delete for the owner.

## References

* Issue #197, ADRs 20261204-038, 20261204-039, 20261207-041.
* C4 diagrams: the FutMeet Guide artifact, topic "League (proposed)" (owner link): https://claude.ai/artifact/AWtWocsXZ69z7HKnZzLvRh
