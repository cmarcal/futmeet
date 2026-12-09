# The balanced draw uses ratings copied into the room's players

* Status: accepted
* Date: 2026-12-08
* Branch/PR: docs/adr-balanced-draw (issue #262)

## Context and Problem Statement

ADR 20261207-042 gave the league owner a grade per regular player per round and a computed average (issue #261, flag `league-scores`). Issue #262 asks for the use that motivated the grades: an opt-in draw that balances the teams by those averages. The default draw does not change (ADR 20261204-039: the list order decides the match group, the shuffle works inside the group).

The draw runs on the server, in the game module: `POST /api/v1/games/:gameId/sort` reads the game's players and calls the pure `sortTeams` of `@futmeet/shared`. Anyone with the game link can press "Sortear Times" (ADR 20261204-038). A game is created from a room, and `createFromRoom` copies the room's players into `game_players` with **new ids**, so a game player cannot be traced back to a league player by id. The room and the game must stay unaware of leagues, owners and users (ADR 042). How do the averages reach the draw without breaking that?

## Decision Drivers

* The room and the game stay alone: they must not know leagues, owners or users, and must not import the league module (ADR 042).
* The default draw, the list order and "Sortear de novo" keep working for everyone else (ADR 039).
* Anyone with the link can still press "Sortear Times" on a league round, as today. No new login for the people playing.
* Ratings are the owner's information. A room or game response must never contain a player's rating.
* The sort stays a pure function with an injectable random source (ADR 039), testable without a database.
* A re-draw must give a different result, so the balancing cannot be deterministic.
* Players who have no rating (rotating players, players added by guests) must not skew the teams.
* The people playing are not told about ratings: the draw is balanced quietly, with no switch to decide and no line to explain.
* The free plan of D1 (ADR 024): no extra read on the common path.

## Considered Options

* **A. Copy the rating into the room's players when the round is created.** The room and the game players get a neutral, optional `rating_tenths`. The draw uses it when present.
* **B. The game asks the league for ratings when it sorts.** A small port, implemented in `composition.ts`, returns a rating per player.
* **C. The league runs the draw and writes the teams.** An owner-only league route sorts and stores the teams through a port of the game module.

## Decision Outcome

Chosen option: **A, a rating copied into the room's players at "Nova rodada"**, because it is the only option where the draw keeps working through the same link and the same button, the room and the game learn nothing about leagues, and the sort stays one pure function. B cannot find the player (the ids differ), and C turns the draw into an owner-only action.

* **Transparent, opt-in by flag.** There is no switch and no per-round choice. While flag `league-balanced-draw` is on, "Nova rodada" copies the ratings automatically whenever at least two regular players of the league have an average; otherwise the round is today's round. The flag is the opt-in: it is off by default and the owner of the deployment turns it on once. The flag gates only the creation of the round: a room created with ratings keeps drawing balanced if the flag is turned off later, because the room does not know about flags.
* **What is copied.** The league module computes each regular player's average (ADR 042, computed on read) and passes `ratingTenths` through the existing `RoomPort` when it creates the round's room. A rotating player, and a regular player with no grade yet, gets no rating. The room stores it as `room_players.rating_tenths` (`INTEGER`, `CHECK (rating_tenths BETWEEN 0 AND 100)`, nullable). `createFromRoom` copies it to `game_players.rating_tenths`. The columns are as neutral as `role`: a number about a player, with no source. Players that a guest adds later have no rating.
* **A snapshot, on purpose.** The rating is the average at the moment the round is created. Grades typed afterwards do not change a draw that was already set up. It keeps the draw reproducible: the same room always draws from the same ratings.
* **Never exposed.** No room or game response, and no shared `Player`, carries the rating. The repositories read it for the sort only, and a test proves the responses do not contain it. The shared `sortTeams` receives the ratings as a separate argument, a map from player id to tenths.
* **The shape of the balanced sort.** When at least two players of the draw have a rating, the sort changes only how a group is split. Everything ADR 039 decides stays: goalkeepers are outside the teams, the team sizes come from `getTeamSizes`, priority players come first in the order, and the list order still decides which pair of teams a player belongs to. Inside a group the split is chosen by rating instead of by role:
  * A player with no rating counts as the mean of the rated players of that draw, so the unrated ones are neutral. If fewer than two players are rated, the draw is the default one.
  * The sort tries many random splits of the group (the random source is injected) and keeps those whose team sums differ by no more than the best one found plus a small tolerance, then picks one of them at random. A re-draw therefore changes the teams, and fixing the random source gives the same result.
  * Role balance is a preference, not a strict order. Among the good splits, the sort keeps those whose role difference between the two teams is within 2 of the fewest (one player moved to the other team changes it by 2) and picks one of them at random. A re-draw can therefore vary even when one split has the best role mix, while a split that stacks a whole role on one team stays out.
  * The priority players of the first match are balanced too. Instead of the alternate deal of ADR 032, the sort splits them between Time 1 and Time 2 by rating, with the same count in each team give or take one. The star keeps its meaning (these players are in the first match) and the teams stay fair. Priority players that did not fit the first match are placed as before.
  * A league round opens with its regular players starred. "Nova rodada" asks the room to create them with the priority star, the same star a person sets in the waiting room, and rotating players come without it. The room only receives a flag on each player and learns nothing about leagues. Because the stars are balanced, starring every regular player no longer switches the balance off.
  * With 2 teams the whole list is one group and the balance covers every player. With more teams each pair is balanced inside itself, like the role balance of ADR 039.
* **Nothing is shown.** No screen, line or response tells the players that the draw uses ratings, and the game has no "balanced" field. The line ADR 039 added about the order stays as it is. The averages stay on the league page, which only the owner opens.

### Sequence

```mermaid
sequenceDiagram
    actor Owner
    actor Guest
    participant Web
    participant API as League module
    participant Room as Room module
    participant Game as Game module
    participant Sort as sortTeams (shared)
    participant D1

    Owner->>Web: Nova rodada
    Web->>API: POST /leagues/:id/rounds
    API->>D1: read regular players and their averages (flag league-balanced-draw on)
    API->>Room: RoomPort.createRoomWithPlayers (players with ratingTenths)
    Room->>D1: room_players with rating_tenths
    API->>D1: league_rounds and links
    API-->>Web: round and room link
    Guest->>Web: opens the room link, joins the list
    Owner->>Web: Criar Partida (as today)
    Web->>Game: POST /games from the room
    Game->>D1: game_players copy rating_tenths
    Guest->>Web: Sortear Times (as today)
    Web->>Game: POST /games/:id/sort
    Game->>D1: read players with their ratings
    Game->>Sort: sortTeams(players, teams, size, random, ratings)
    Sort-->>Game: teams
    Game->>D1: write teams
    Game-->>Web: game without ratings
```

### Database

```mermaid
erDiagram
    room_players {
        TEXT id PK
        TEXT room_id FK
        INTEGER rating_tenths "new, nullable, 0 to 100, never returned by the API"
    }
    game_players {
        TEXT id PK
        TEXT game_id FK
        INTEGER rating_tenths "new, nullable, copied from the room player, never returned"
    }
```

One migration adds both columns. Nothing else changes: the league tables of ADR 042 and the scores table stay as they are, and a league round is still a room with no reference to its league.

### Positive Consequences

* The room and the game stay alone. They store an optional number about a player and know nothing about where it came from.
* The people playing use the same link, the same list and the same button, and see nothing new. The owner has nothing extra to decide when creating a round.
* The default draw and every room that is not a league round are untouched.
* The ratings never leave the server, and the sort is still one pure function.
* No league query at sort time, so no extra read on the common path.

### Negative Consequences

* Two hot tables get a column, and the room module and the game module get a small change (store and copy the number, hand it to the sort). The change stays neutral, but it is not zero.
* The rating is a snapshot: grades typed after "Nova rodada" are not used for that round.
* The owner cannot ask for a plain random round in a league that has averages. If someone needs that, a league-level setting can be added later; it is not built now.
* If the flag is turned off, rooms that already carry ratings keep the balanced draw.
* The balanced split is a sampling search with a tolerance, which is harder to explain than "role by role". The tolerance needs tuning with real data.

## Pros and Cons of the Options

### A. Copy the rating into the room's players at "Nova rodada"

* Good, because the room and the game keep the single responsibility of lists and teams, and the draw uses the same pure function.
* Good, because a guest-added player has no rating, so nobody can borrow someone else's.
* Good, because everyone keeps the same link and button.
* Bad, because two tables get a column and the rating is a snapshot.

### B. The game asks the league for ratings when it sorts

* Good, because the averages are the current ones and no column is added.
* Bad, because the game must find each player in the league, and the ids differ: only the name remains, and a guest who adds "Lucas" to the game would take Lucas's rating.
* Bad, because the game module would depend on a ratings port, and a rule such as "only the owner may ask for a balanced draw" needs the user, which the game must not know.
* Bad, because the sort now needs a league read, which costs a query on every draw of a league round.

### C. The league runs the draw and writes the teams

* Good, because the ratings never leave the league module.
* Bad, because only the owner could draw, so the guests lose "Sortear Times" on league rounds, which breaks "same link, same behavior".
* Bad, because the game module needs a way to accept finished teams, so there are two paths that write teams, or the algorithm is copied.
* Bad, because the game page, which is where the button lives, would not know about the league route.

## Decided with the owner

* The default draw does not change for anyone who is not in a league with averages (ADR 042).
* The draw is transparent: no switch and no note for the players. "Opt-in" in issue #262 means the flag `league-balanced-draw`, turned on once, and not a choice per round.
* Rotating players have no rating and count as neutral (ADR 042).
* The balanced mode keeps ADR 039's groups: the list order still decides the pair of teams a player belongs to and the balance works inside the pair. It does not ignore the list order.

## Open Questions

* The tolerance of the balanced split, in points of team average, and how many random splits to try. They are tuned in the implementation with tests, and the ADR records the final numbers.
* Whether the players should ever be told that the league's draw uses averages. This ADR says no; the owner can revisit it.
* A league-level setting to turn the balanced draw off for one league, if an owner asks for it.
* Whether a player a guest adds to a league room can be matched to a league player later (this ADR does not do it).

## References

* ADR 20261207-042: the league as a separate aggregate that reuses rooms
* ADR 20261204-039: the list order decides the match group
* ADR 20261204-038: RSVP identity without owners or cookies
* ADR 20261204-037: goalkeepers outside the teams
* Issue #262, issue #261, epic #197
