# Priority players share the first two teams

* Status: accepted (which priority players make the first two teams is now decided by list order: see ADR 20261201-033)
* Date: 2026-12-01
* Branch/PR: fix/priority-first-match

## Context and Problem Statement

ADR 031 made the priority (starred) players fill Time 1 first. In a pickup game the first match is played by two teams, Time 1 and Time 2, and the star means "plays in the first match". With ADR 031, Time 1 got all the stars and Time 2 got none, so the first match was lopsided. How should the priority players be placed?

## Decision Drivers

* The star promises a place in the first match, which is played by two teams.
* The two teams of the first match should be about equal in stars.
* A game can have more stars than those two teams hold.
* The result must still change on every sort, and keep the team sizes from `getTeamSizes`.

## Considered Options

* Fill Time 1 first, then Time 2 (ADR 031).
* Share the priority players between the first two teams, and send the overflow to Time 3, then Time 4.
* Spread the priority players over all the teams (ADR 030).

## Decision Outcome

Chosen option: **share the priority players between the first two teams, then overflow in team order**, because those two teams play first and should be even.

* The priority players are shuffled and dealt alternately to Time 1 and Time 2. Which of the two starts is picked at random, so the extra player of an odd count does not always go to Time 1.
* When the two teams are full, the next priority players go to Time 3, then Time 4, each filled before the next. Pairing Time 3 and Time 4 the same way was not requested and is left out.
* The other players are shuffled and take the places left, from Time 1 onwards, so every team keeps its size.
* Inside a team the priority players are listed first.

This supersedes the rule in ADR 031. The team sizes and the shuffle of ADR 030 stand.

### Positive Consequences

* The two teams of the first match get the same number of stars, give or take one.
* Stars never sit in a team that waits while the first two teams have room.

### Negative Consequences

* With many stars, Time 3 and later get stars only after the first two teams are full, so the later teams can differ a lot in stars.
* The rule assumes the first match is played by exactly two teams (`FIRST_MATCH_TEAMS = 2`).

## Pros and Cons of the Options

### Fill Time 1 first

* Good: simple.
* Bad: Time 1 gets all the stars and Time 2 none.

### Share between the first two, overflow in order

* Good: even first match, and it matches how the game is played.
* Bad: a special case for the first two teams.

### Spread over all teams

* Good: no team gets many stars.
* Bad: a star can land in a team that waits.
