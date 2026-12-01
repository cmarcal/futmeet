# Priority players fill the first teams

* Status: superseded by ADR 20261201-032 (priority players share the first two teams instead of filling Time 1)
* Date: 2026-12-01
* Branch/PR: fix/priority-first-teams

## Context and Problem Statement

ADR 030 dealt the starred (priority) players round-robin before the others, so that they spread over the teams. In a pickup game with three teams, two play and one waits, so the star means "this player plays in the first games". Spread over the teams, a starred player can land in the team that waits. Where should the starred players go?

## Decision Drivers

* A star is a promise to play early, which only holds for the first teams.
* One rule for every split, with or without `playersPerTeam`.
* The result must still change on every sort.

## Considered Options

* Keep spreading the priority players over the teams (ADR 030).
* Fill the first teams with the priority players, then the rest in the places left.
* Keep the spread and sort the teams so that the one with the most stars is first.

## Decision Outcome

Chosen option: **fill the first teams with the priority players, then the rest**, because it is the only option that guarantees the starred players the first teams.

* `sortTeams` shuffles the priority players and the other players separately, puts the priority players first and cuts that list into the team sizes from `getTeamSizes`, `Time 1` first.
* The priority players are shuffled among themselves, so which of them lands in `Time 1` changes on each sort. Inside a team, they are listed first.
* When there are more priority players than places in `Time 1`, the next ones go to `Time 2`.

This supersedes the sentence "starred players stay spread across the teams" in ADR 030. The rest of ADR 030 stands.

### Positive Consequences

* Starred players are always in the first teams.
* The rule has no special case for the team size or the team count.

### Negative Consequences

* A game where most players are starred gives one team almost only starred players and the last team none, so the strength of the teams is not balanced. The star decides who plays first, not how strong a team is.
* Which team is "first" is its number, `Time 1` and up. A player who joins a later team waits.

## Pros and Cons of the Options

### Keep spreading

* Good: no team gets all the stars.
* Bad: a starred player can be in the team that waits.

### Fill the first teams

* Good: the star keeps its meaning.
* Bad: the teams are not balanced by stars.

### Spread, then order the teams by stars

* Good: balanced teams.
* Bad: the first teams would not be filled by priority players, and the order of teams would no longer be `Time 1`, `Time 2`.
