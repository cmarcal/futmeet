# Game reads its details from its room

* Status: accepted
* Date: 2026-12-02
* Branch/PR: feat/fm-198

## Context and Problem Statement

A host can set optional match details (date, time, place, map link, cost) on a room. The game page and the results page show the same details. A game is created from a room, so the question is where the game gets its details: copied into new columns on `games`, or read from its room.

## Decision Drivers

* Details can only change while the room has no game, so after the game exists they never change
* No second copy that can drift from the first
* The start write must stay one atomic batch (ADR 20261129-021) and as small as today
* `games.room_id` is nullable, and a game without a room must keep working

## Considered Options

* Copy the details into new columns on `games` in the start batch.
* Read the details from the room with a LEFT JOIN on `games.room_id`.

## Decision Outcome

Chosen option: **read from the room with a LEFT JOIN**. The room update is guarded by "no game exists for this room", so the room row is frozen once the game exists and a read through the join always returns what the host saw at start. A game with no room gets null details.

### Positive Consequences

* No new columns on `games` and no change to the start batch.
* One source of truth for the values.

### Negative Consequences

* Game reads depend on the room row. If a later feature lets the host edit details after the start, or deletes rooms (the foreign key blocks that today), the game must switch to its own copy. A later migration can do that by copying values from the room.

## Pros and Cons of the Options

### Copy into `games`

* Good, because a game is self-contained.
* Bad, because it adds six columns, a second mapping and more statements in the start batch for data that cannot change.

### Read from the room

* Good, because it adds nothing to the write path.
* Bad, because of the dependency noted above.
