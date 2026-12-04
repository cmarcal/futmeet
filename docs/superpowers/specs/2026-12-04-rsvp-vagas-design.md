# RSVP first slice: vagas, progress bar, derived waitlist

Task: FM-212. Map: issue #207. Decision tickets: #208 (domain model), #212 (where vagas is set).

## Intent

Let the organizer cap a room at a number of players ("vagas") and see how full it is. Players past the cap wait in a list that fills in arrival order. The waiting room is already the invitation (its URL is shared), so no new page is needed.

## Goals

- Optional `vagas` (max players) match detail on the room.
- A progress bar `n / vagas` in the waiting room, with a stepper to change it.
- A "Lista de espera" section for rows past `vagas`, derived from arrival order.
- Only the first `vagas` players go to the game on Criar Partida.
- No drag-reorder and no priority star in the waiting room.

## Non-goals

- The friend's "Entrar na lista" block (the existing name field already adds a player).
- Vagas in the invite message (#214), the game-page chip and limit (#213), identity and organizer (#209).
- Any stored status or stored waitlist.

## Constraints

- Match details are one replace-all `PUT /rooms/:roomId/details`, with no owner check, rejected once a game exists (ADR 20261202-035).
- D1 migrations are forward-only; repositories write with one guarded statement.
- CSS Modules, mobile first, accessible controls (CLAUDE.md).

## Approaches

1. **Derived waitlist (chosen).** `vagas` is one nullable column. A pure function splits rows into the first N and the rest. No new state, removing a row promotes the next one for free.
2. A waitlist table or a status column. Rejected: it brings back the status the owner removed and needs promotion logic.

## Design

- **Shared:** `RoomDetails.maxPlayers: number | null`; `roomDetailsBodySchema.maxPlayers` is an integer 2 to 100, nullable. `splitByCapacity(players, maxPlayers)` returns `{ confirmed, waiting }`; `null` means everyone is confirmed.
- **API:** migration `0008_add_room_max_players.sql` adds `rooms.max_players INTEGER CHECK (NULL or BETWEEN 2 AND 100)`. `detailsColumns`, `rowToDetails` and the `updateDetails` query carry it. The room service's `startGame` passes only the first `maxPlayers` rows to the game.
- **Web:** `Vagas` field in the details form (`roomDetailsForm.ts`), a "N vagas" line in the summary, a progress block with a − / + stepper that saves through `saveDetails`, "Sem limite" with a "Definir vagas" button that opens the form, and a "Lista de espera" section. `WaitingRoomPage` stops passing `onReorder` and `onTogglePriority` to `PlayerList`.

## Calls made without the owner

- Lowering `vagas` below the row count removes nobody; the extra rows become the waitlist.
- Concurrent saves can overwrite each other (accepted, as for the other details).
- The stepper stops at 2; clearing `vagas` is done in the details form.

## Left to the builder

Exact component and CSS structure, copy for the empty and full states, test layout.
