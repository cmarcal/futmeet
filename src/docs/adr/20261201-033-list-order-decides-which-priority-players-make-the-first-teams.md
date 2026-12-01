# List order decides which priority players make the first two teams

* Status: accepted
* Date: 2026-12-01
* Branch/PR: fix/priority-list-order

## Context and Problem Statement

ADR 032 shuffled all the priority players and dealt them to the first two teams, with the overflow going to Time 3 and later. When there are more priority players than those two teams hold, the shuffle decided which stars play the first match, so a star at the top of the list could end up in Time 3 while one at the bottom played first. What should decide who makes the first two teams?

## Decision Drivers

* The list is ordered by the people who run the game: the players higher in it are the ones they want first.
* The split between Time 1 and Time 2 should still change on every sort.
* No effect when all the priority players fit in the first two teams.

## Considered Options

* Shuffle all the priority players, then deal them (ADR 032).
* Take the priority players for the first two teams in list order, shuffle only those between Time 1 and Time 2, and send the rest to Time 3 and later in list order.
* Keep the list order everywhere, with no shuffle of the priority players.

## Decision Outcome

Chosen option: **list order picks who makes the first two teams, the shuffle only splits them between Time 1 and Time 2**, because it keeps the order meaningful where it matters and the draw random where it does not.

* `sortTeams` takes the priority players in list order. The first ones, up to the places of Time 1 and Time 2, are shuffled and dealt alternately to those two teams, starting with a random one.
* The remaining priority players go to Time 3, then Time 4, each filled before the next, in list order.
* The regular players are shuffled as before and take the places left.
* With the priority players that fit in the first two teams, nothing changes from ADR 032.

This supersedes the sentence in ADR 032 that shuffled all the priority players. The rest of ADR 032 stands. Dragging a player in the list now matters for the priority players that overflow, because it changes their order.

### Positive Consequences

* A star higher in the list is never left out of the first match for one lower in the list.
* The list order has a visible effect again, only on the priority players.

### Negative Consequences

* Which of the overflow stars land in Time 3 or Time 4 does not change between sorts. Only the split of the first two teams and the draw of the regular players do.
* The order of the list is the order the players were added unless someone reorders it, so it favors the players who joined first.

## Pros and Cons of the Options

### Shuffle all the priority players

* Good: every sort is different.
* Bad: the list order is ignored even when there are more stars than places.

### List order for the first two teams, shuffle between them

* Good: the order decides who plays first, the shuffle keeps the two teams even.
* Bad: the overflow is fixed by the list.

### List order everywhere

* Good: fully predictable.
* Bad: no change on a re-sort for the stars, and the first match would always be the same two teams of stars.
