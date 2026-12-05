# The list order decides which match group a player is in

* Status: accepted
* Date: 2026-12-04
* Branch/PR: feat/draw-keeps-list-order

## Context and Problem Statement

ADR 20261201-030 shuffled every non-priority player over all teams, so the order of the game list had no effect on the draw: a player at place 12 could land in Time 1 and a player at place 2 in Time 4. Moving a player up the list is getting easier on a phone, and the owner wants the order to count. Example: 12 players and at most 5 per team give teams of 5, 5 and 2, and the last two players of the list must be in Time 3 on every draw. How much of the draw should the list order decide?

## Decision Drivers

* The order must decide team membership first; the shuffle only works where the order does not decide.
* "Sortear de novo" must still give a different result.
* Team sizes keep coming from `getTeamSizes`, and priority players still play the first match (ADRs 20261201-032 and 20261201-033).
* Role balance (ADR 20261203-036) and goalkeepers outside the teams (ADR 20261204-037) keep working.
* The sort stays a pure function with an injectable random source.

## Considered Options

* **A. One group per match.** Teams play in pairs (Time 1 + Time 2, Time 3 + Time 4, ...). The list order picks the group, the shuffle works inside the pair.
* **B. One group per team.** Team k takes the k-th slice of the list; almost nothing is left to shuffle.
* **C. Only the first match keeps the order.** Everything after it is shuffled as before.

## Decision Outcome

Chosen option: **A, one group per match**, confirmed by the owner, because it keeps the order meaningful for every match and "Sortear de novo" still changes the teams.

* The order is the priority players followed by the other outfield players, each in list order. The game players reach `sortTeams` in list order (the `position` order the API already reads).
* Groups are the pairs of teams. Each takes as many players from the order as its teams have places (`getTeamSizes`). An odd last team is a group of one and takes its players in list order.
* Inside the first group the rules are the ones of ADR 20261201-032: the priority players are shuffled and dealt alternately to the two teams, starting with a random one.
* Priority players that do not fit the first match keep going to Time 3, then Time 4, each filled before the next, in list order. They belong to the group of the team they land in, and the rest of that group is filled with the next non-priority players of the list.
* The other players of a group are grouped by role, shuffled per role and given to the team of the group with room and the fewest players of that role (ties: most places left, then random). Players with no role take the places left in the group. Role balance therefore holds inside a group, not across all teams.
* Goalkeepers are dropped before the sizes are worked out and are not in a group.

With Ana at place 1 and Elisa at place 5 as priority players, 12 players and 5 per team give: Time 1 and Time 2 share Ana, Elisa and places 2, 3, 4, 6, 7, 8, 9 and 10, mixed between the two; Time 3 is always places 11 and 12. With 4 teams of 3: Time 1 and Time 2 get Ana, Elisa and places 2, 3, 4 and 6; Time 3 and Time 4 get places 7 to 12.

This supersedes the consequence of ADR 20261201-030 that the list order is ignored, and changes the shuffle described in ADR 20261203-036: the greedy role balancing now runs per group instead of over every team.

### Positive Consequences

* Moving a player up the list moves them towards the first match.
* A draw never moves a player to a different group; only the split inside the group changes.
* Team sizes and the priority rule are unchanged.

### Negative Consequences

* With 2 teams nothing changes, and with many teams the variety of a re-draw is smaller because each group only mixes its own players.
* Role balance across groups is no longer guaranteed. A list with all defenders at the top gives the first match only defenders.
* The page has to say that the order matters, so the game page shows a short line under "Sortear Times".

## Pros and Cons of the Options

### A. One group per match

* Good: the order matters and a re-draw still changes the teams.
* Bad: roles are only balanced inside a group.

### B. One group per team

* Good: the order is kept completely.
* Bad: a re-draw would only change the role distribution; too rigid.

### C. Only the first match keeps the order

* Good: smallest change.
* Bad: the order means nothing after the first match, so the owner example (last two places in Time 3) fails.
