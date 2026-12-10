# Read-only league stats behind a revocable token

* Status: accepted
* Date: 2026-12-10
* Branch/PR: feat/league-share-link (issue #297, epic #298)

## Context and Problem Statement

Everything in a league is owner-only (ADR 20261207-042): a league that is not yours answers 404. The owner now wants players to see the stats (grade averages, top scorers, top assisters, goals per game, attendance, player of the week) without an account. ADR 20261207-041 keeps players anonymous on purpose, so signing players in or linking them to Google accounts is a later improvement, not this change. What is the smallest way to let someone who holds a link read the stats, and let the owner turn it off?

## Decision Drivers

* The owner must be able to revoke access at any time, and a revoked link must stop working at once.
* The link must not be guessable and must not be derivable from anything the owner already shares (the league id appears in owner URLs and API paths).
* The public answer carries stats only: no rooms, no roster management, no ids the owner needs, no owner data (ADR 20261207-041: no email, no profile).
* The first unauthenticated league read must not widen the API's authentication rules for every other route.
* Services do no pre-check reads and repositories use one statement or one `db.batch` (ADR 20261129-021).
* No new feature flag (owner decision, 2026-12-10): the feature stays under `league`, and since the data is grades and stats, under `league-scores` too.
* Cloudflare free plan: one public read must stay a single batch.

## Considered Options

* **A. A random token stored on the league.** `leagues.share_token`, 256 random bits, NULL until the owner creates it, set back to NULL to revoke. A public route looks the league up by token.
* **B. A signed, stateless token** (HMAC of the league id with `SESSION_SECRET`). Nothing stored, but one league's link cannot be revoked without rotating the secret for every league, and the owner cannot get a new link.
* **C. A `public` boolean on the league**, read by its id. Revoking is easy, but the id is already in the owner's URLs and in the API paths, so "off" and "on" would share one stable address that anyone who ever saw it can keep trying.

## Decision Outcome

Chosen option: **A, a random token stored on the league**, because it is the only option that revokes one league at once, gives the owner a fresh link on demand and keeps the address unrelated to the league id.

* **Migration `0018`** adds `leagues.share_token TEXT` (NULL by default) and a partial unique index on it where it is not NULL. A token is 32 bytes from `crypto.getRandomValues`, base64url (43 characters). It is stored as is, not hashed: the owner must be able to see the link again. Anyone who can read the database can already read the stats, so a hash would add nothing against that reader.
* **Owner routes**, behind `league`, `league-scores` and the signed-in check, a league that is not yours answers 404: `GET /api/v1/leagues/:id/share` returns `{ token }` (null when off), `POST` turns it on and is idempotent (an existing token is kept), `DELETE` revokes. Turning it off and on again gives a new token, so a revoked link never comes back.
* **One public route**, `GET /api/v1/shared/leagues/:token`. It stays behind the same anonymous session cookie that every API call already needs (the browser gets one from `POST /session`), so the authentication check and the rate limits do not change. Signing in with Google is not needed. It answers 404, with the same body, for an unknown or revoked token and while either flag is off.
* **The answer is stats only**: the league name, the number of rounds held, per-player averages and totals keyed by the player's name, and the player of the week of the newest graded round. It carries no ids, no rooms, no round list, no details (place, cost), no roster kinds. Names are unique in a league ignoring case (ADR 042), so a name identifies a player inside one answer. Only regular players appear.
* **Read-only by construction**: the public route is `GET` only and reads with statements keyed by the token, so it cannot reach another league or write.
* A token in a URL can end up in browser history, a chat preview or a referrer. The page sends no outgoing links, and the owner can revoke. It is a capability link like any shared document link; that trade-off is accepted.
* Option B was rejected for revocation and option C for the stable address.

### Consequences

* Good: revocation is one `UPDATE`; no change to the authentication rules; the public payload is small and reviewable in one place.
* Bad: the token is readable in the database (accepted above); a viewer needs the anonymous session cookie, so a client that never calls `POST /session` cannot read it (the web app always does).
* Later: linking players to accounts (option b of the grilling session) can add a second, authenticated read without changing this one.
