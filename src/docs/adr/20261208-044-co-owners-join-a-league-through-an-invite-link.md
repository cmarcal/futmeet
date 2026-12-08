# Co-owners join a league through an invite link

* Status: proposed
* Date: 2026-12-08
* Branch/PR: docs/adr-league-admins (issue #263)

## Context and Problem Statement

ADR 20261207-042 gives a league one owner, `leagues.owner_user_id`, and every league route is owner-only. It wanted co-owners but switched them off for the MVP, and left one question open: how does a second person become a co-owner? Issue #263 asks for that, behind its own flag `league-admins`.

Two facts limit the answer. ADR 20261207-041 stores only the identity provider and the provider's subject for a user: no name and no email. So the app cannot look a person up by email or Google account, and the owner cannot see who someone is from our data. And there is no outbound messaging (no email, no SMS) and none is wanted yet. What the owner already does is send links over a chat app, as they do with the room link.

## Decision Drivers

* No contact data is stored and no message is sent by the app (ADR 041).
* The owner must be able to tell who the co-owners are without us storing their name.
* A co-owner has an account: managing a league needs the same signed-in session as the owner (ADR 041, ADR 042).
* An invitation must be hard to guess, usable once, expire, and be revocable by the owner.
* The check "may this user manage this league" stays one repository query (ADR 042).
* The room and the game stay unaware of leagues and users (ADR 042). Nothing here touches them.
* The league module keeps D1 reads and writes small: one guarded statement or one `db.batch` per request (ADR 20261129-021).

## Considered Options

* **A. An invite link.** The owner creates an invite, shares its link, and a signed-in user who opens it becomes a co-owner.
* **B. Invite by email or Google account.** The owner types who to add.
* **C. Transfer ownership instead of adding co-owners.** One owner at a time, and the owner can hand the league over.
* **D. An admin link that needs no account.** Whoever holds the link can manage the league.

## Decision Outcome

Chosen option: **A, the invite link**, because it is the only option that adds a second manager without storing contact data or sending a message, and it keeps every manager an account holder.

* **Roles.** The owner stays `leagues.owner_user_id` and is unchanged. A co-owner is a row in `league_admins (league_id, user_id)`. There are two kinds of check: *manage* (owner or co-owner) and *owner only*.
* **What a co-owner can do.** Everything that changes the league's content: edit the details, manage the players, create rounds, enter scores, and see the averages. Both the owner and a co-owner see ratings, since both manage the league.
* **What only the owner can do.** Delete the league, create or revoke invites, remove a co-owner. A co-owner can leave a league. Ownership transfer is not built.
* **The invite.** The owner types a short label ("Bruno") and the API returns a link once, built from a random token of 128 bits. Only a SHA-256 hash of the token is stored, like the session token in ADR 041, so a database leak does not leak working invites. An invite is single use and expires after 7 days. The owner sees the pending invites by label and can revoke them.
* **The label is the name.** The label is text the owner typed, copied to the co-owner's row when the invite is accepted. It is the only way the owner tells co-owners apart, and it is not data from the identity provider.
* **Accepting.** The link opens a page of the app. A signed-in user presses "Aceitar convite" and the web calls `POST /api/v1/leagues/invites/accept`. A user who is not signed in goes through sign-in first and comes back to the same page. If the user already owns or co-owns the league, accepting changes nothing.
* **Not found, not forbidden.** A league that is not yours still answers 404 (ADR 042). A wrong, used or expired token answers one generic 404 for all three, so a guess learns nothing.
* **A limit.** At most 5 co-owners per league, to bound the table and the owner's surprise.
* **The flag.** `league-admins`, off by default. With it off every new route answers 404 and the existing league routes check only the owner, as today.

```mermaid
sequenceDiagram
    actor Owner
    actor Friend as Co-owner
    participant Web
    participant API as League module
    participant D1

    Owner->>Web: Co-donos, Convidar, label "Bruno"
    Web->>API: POST /leagues/:id/invites { label }
    API->>D1: guarded INSERT league_invites (token hash, expires_at)
    API-->>Web: { url } with the token, shown once
    Owner-->>Friend: sends the link in a chat app
    Friend->>Web: opens the link (signs in if needed)
    Web->>API: POST /leagues/invites/accept { token }
    API->>D1: one batch: mark the invite used if open and not expired, INSERT league_admins
    API-->>Web: { leagueId }
    Note over API,D1: every manage route now checks owner OR league_admins
```

### Database model

```mermaid
erDiagram
    users ||--o{ leagues : "owns (owner_user_id)"
    leagues ||--o{ league_admins : "has co-owners"
    users ||--o{ league_admins : "co-owns"
    leagues ||--o{ league_invites : "has pending invites"
    users ||--o{ league_invites : "accepted_by_user_id"

    league_admins {
        TEXT league_id FK "leagues.id, ON DELETE CASCADE"
        TEXT user_id FK "users.id, ON DELETE CASCADE"
        TEXT label "typed by the owner, 1 to 40 chars"
        TEXT created_at "ISO 8601 UTC"
    }
    league_invites {
        TEXT id PK "uuid"
        TEXT league_id FK "leagues.id, ON DELETE CASCADE"
        TEXT token_hash UK "SHA-256 of the token"
        TEXT label "typed by the owner, 1 to 40 chars"
        TEXT expires_at "ISO 8601 UTC"
        TEXT used_at "null while open"
        TEXT accepted_by_user_id FK "users.id, null while open, ON DELETE SET NULL"
        TEXT created_at "ISO 8601 UTC"
    }
```

* `league_admins` has a primary key on `(league_id, user_id)`. Index: `league_invites (league_id)`.
* Migration `0017` adds both tables (the number is the next free one when this is built).
* The manage check is one statement: `owner_user_id = ? OR EXISTS (SELECT 1 FROM league_admins WHERE league_id = ? AND user_id = ?)`. It replaces the owner predicate on the manage routes. The owner-only routes keep today's predicate.
* "Minhas ligas" lists the leagues a user owns and the ones they co-own, with a label showing which.

### Consequences

* Good, because no email, name or contact detail is stored, and no message is sent.
* Good, because every manager is a signed-in account, so each can be removed individually.
* Good, because the rest of the league tables do not change, as ADR 042 planned.
* Bad, because whoever holds an unused link can become a co-owner. The invite is single use, expires in 7 days and can be revoked, and the owner sends it to a person they chose, but a link forwarded by mistake is a risk. It is the cost of not knowing who the person is.
* Bad, because the owner cannot see a co-owner's real identity, only the label they typed. This follows from ADR 041.
* Bad, because sign-in must be able to return to the invite page after the identity provider's redirect. That needs a safe "come back to this path on our own site" step in the sign-in flow, which does not exist yet.
* Bad, because a co-owner can enter or change scores. The league page cannot tell the owner who did it, since there is no author column. A later change could add one.

## Pros and Cons of the Options

### A. An invite link

* Good, because it needs no contact data and no outbound message.
* Good, because it matches how the owner already shares a room link.
* Bad, because the link is a bearer secret until it is used or expires.

### B. Invite by email or Google account

* Good, because the owner would know exactly who is invited.
* Bad, because ADR 041 stores no email and no name, so there is nothing to look a person up by. Storing contact data would reverse that ADR.
* Bad, because the app has no way to send the invitation anyway.

### C. Transfer ownership instead of co-owners

* Good, because it needs no new table and every league still has exactly one manager.
* Bad, because it does not meet the need: the original owner loses access, and a league run by two people stays impossible.

### D. An admin link that needs no account

* Good, because it is the simplest for the person invited.
* Bad, because the link is permanent authority with no account behind it, which ADR 042 rules out (every league route needs a signed-in session).
* Bad, because nobody can be removed individually; the owner would have to replace the link for everyone.

## Decided with the owner

* Co-owners are wanted but off in the MVP, behind their own flag (ADR 042).
* There is no invitation by email, SMS or any other message from the app.

## Open Questions

* How long an invite lasts. This ADR proposes 7 days.
* The limit of 5 co-owners per league. Proposed, not decided.
* Whether a co-owner should also see who changed a score, which needs an author column on the scores.
* What happens to a league when its owner's account is deleted (ADR 042 cascades the league). Co-owners would lose it too. A later transfer of ownership could answer this; it is not built here.

## References

* ADR 20261207-041: optional Google sign-in as the identity layer
* ADR 20261207-042: the league as a separate aggregate that reuses rooms
* Issue #263, epic #197
