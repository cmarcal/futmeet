# RSVP identity without owners or cookies

* Status: accepted
* Date: 2026-12-04
* Branch/PR: feat/fm-209 (ticket #209, part of #207)

## Context and Problem Statement

The RSVP flow is one list: a friend types a name, joins, and either holds a vaga or waits behind the limit set in FM-212. There is no status to change and no creator override. The question is how a player is recognised without accounts: what happens when two people share a name, who may remove a row, whether a device cookie is needed, whether an organizer role exists, and what a bad actor holding the link can do.

What the code does today:

* A room has no owner. The `rooms` table holds only `id`, `created_at` and the optional detail columns, with no creator column (`apps/api/migrations/0001_create_rooms.sql`, `0006_add_room_details.sql`, `0009_add_room_max_players.sql`).
* Player names are not unique. `room_players.name` has only a length check, and the only unique index on the table is `(room_id, position)` (`apps/api/migrations/0002_create_room_players.sql`). The add-player schema checks the name length and nothing else (`packages/shared/src/schemas/index.ts`).
* Every room route is open to any caller who has the room id. `PUT /:roomId/details`, `POST /:roomId/players`, `DELETE /:roomId/players/:playerId`, `DELETE /:roomId/players` and `POST /:roomId/start` run no owner or identity check (`apps/api/src/modules/room/route/index.ts`, `apps/api/src/modules/room/service/index.ts`). The details PUT is only rejected once a game exists.
* The only caller check is the session cookie `fm_session`. It is signed, carries a random id and an expiry, and is not tied to a room or a person, so it proves "a browser that called the API", not "the person who added this row" (`docs/how-it-works.md`, ADR 20260406-011).
* Only room creation and `start` are rate limited (`createLimit`). Adding and removing players are not.

## Decision Drivers

* The app has no accounts, and the product goal is a link a friend can open and use in seconds
* Today's behaviour for names and removal works, and no user has asked for more
* A cookie would not survive a new phone or cleared storage, so it cannot be the only way to leave a list
* Any restriction must be enforceable on the server, not only hidden in the UI
* Smaller surface for v1: no new column, route or migration

## Considered Options

* Names: allow duplicates, suffix duplicates ("Lucas 2"), or reject a duplicate
* Removal: anyone with the link removes any row, or only the device that added the row
* Device cookie: none, or a per-room cookie that marks "your row" with a "Você" pill
* Organizer role: none, or a device-cookie organizer for vagas and starting the match
* Abuse: accept it in v1, or add limits and ownership now

## Decision Outcome

Chosen options:

1. **Name collisions are allowed.** Two players can share a name. Rows are told apart by their number in the list. There is no suffixing and no rejection. This is how the API behaves today, so no code changes.
2. **Anyone with the room link can remove any row**, using the existing x. A friend who cannot come removes their own row or does not join. There is no cookie-based ownership in v1.
3. **No device cookie and no "Você" pill in v1.** A per-room cookie would only mark "your row". It is not needed now. Revisit it if abuse appears, or if leaving the list from another device matters.
4. **There is no organizer role.** Editing vagas and creating the match stay open to anyone with the link, like the other details today. A device-cookie organizer is optional hardening for later.
5. **Abuse is accepted in v1.** A bad actor with the link can remove every row, fill the list so real friends land in the waiting list, change vagas, or start the match. This is already true of the player list, and the room link is the only secret.

No migration, route or schema changes, and no tests are added, because this ADR changes no code.

### Positive Consequences

* Nothing to build or migrate, so the RSVP stack stays small
* A friend on a new phone can still remove their row, which a cookie-only scheme would block
* Two friends named "Lucas" can both join without an error

### Negative Consequences

* Two rows with the same name look alike, so a friend who taps the wrong x removes the other person. The row number is the only hint.
* A bad actor with the link can wipe or flood the list, and the API does not stop it. Adding and removing players have no rate limit.
* Nobody can tell which row is theirs at a glance, since there is no "Você" mark
* Anyone can change vagas or start the match, so a stray tap by a guest changes the game for everyone

## Pros and Cons of the Options

### Allow, suffix or reject duplicate names

* Good (allow), because it matches today's behaviour and never blocks a real second Lucas
* Good (allow), because the list position already separates rows
* Bad (suffix), because the API would rewrite what a user typed and the suffix shifts when a row is removed
* Bad (reject), because the second Lucas is told no and has to invent a different name, and a check needs a read before the write (ADR 20261129-021 forbids that)

### Anyone removes any row or only the owning device

* Good (anyone), because there is no identity to lose and no new state
* Good (anyone), because the host can clean up a list from any phone
* Bad (anyone), because a stranger with the link can remove people
* Good (owning device), because it blocks casual tampering
* Bad (owning device), because it needs an ownership column, a cookie per room, a migration and an escape hatch for lost cookies

### No cookie or a per-room cookie with a "Você" pill

* Good (no cookie), because there is nothing to expire, clear or explain
* Good (cookie), because the friend sees which row is theirs and could leave from the same device
* Bad (cookie), because it only works on one browser, so it cannot be the only way to leave, which makes it a convenience rather than a need

### No organizer or a device-cookie organizer

* Good (none), because the API has no owner today and vagas and the match are as open as the other details
* Good (cookie organizer), because it would stop guests from editing vagas or starting the match
* Bad (cookie organizer), because it needs a creator marker on the room, a way to recover on a new phone, and server checks on the details and start routes

### Accept abuse or add limits now

* Good (accept), because the room link is already the only secret and no incident has been reported
* Bad (accept), because the exposure is real, and the first sign of abuse should trigger the cookie and organizer work above
* Good (limits now), because it would blunt flooding
* Bad (limits now), because it adds work for a risk that has not shown up
