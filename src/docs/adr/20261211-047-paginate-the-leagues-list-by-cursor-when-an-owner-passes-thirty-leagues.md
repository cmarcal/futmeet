# Paginate the leagues list by cursor, but only when an owner passes thirty leagues

* Status: proposed
* Date: 2026-12-11
* Branch/PR: docs/leagues-pagination-rfc

## Context and Problem Statement

`GET /api/v1/leagues` returns every league of the signed-in owner in one answer, newest first, each with a player count and the place name. The leagues page renders all of them. Nothing limits how many leagues an owner can create. On a 390x844 phone with 25 leagues the page is about 2,800 px tall (measured with fixture data); the create form no longer adds to that since it moved behind a button at the top. Should the list be paginated, and if so how and when?

What exists today, from the code:

* The query is `selectSummariesByOwner`: `WHERE owner_user_id = ? ORDER BY created_at DESC, id DESC`, with a correlated `COUNT(*)` over `league_players` per league. The only index is `idx_leagues_owner_user_id` on `owner_user_id`, so D1 reads all the owner's leagues and sorts them.
* The web app fetches once (`useLeagues`, TanStack Query, key `leaguesKey`) and invalidates that key after a league is created or deleted.
* The web app and the API ship together in one Worker (ADR 20261129-026), so the answer's shape can change without a compatibility window.
* The product reality is a handful of leagues per owner: a pickup group, maybe two or three. Nothing in the product or the data says owners with dozens exist yet.

## Decision Drivers

* The cost to an owner with few leagues must stay zero: no extra tap, no extra request, no changed layout.
* An owner with many leagues must reach the one they play every week without scrolling past the rest, and must still be able to find an old one.
* A page must stay stable when a league is created or deleted while it is open (no duplicated or skipped cards).
* Cloudflare free plan: D1 bills rows read, so a query that reads and sorts every league for each page costs more than one that stops early.
* Consistency with the existing code: list queries are one prepared statement behind the Route → Controller → Service → Repository → Query layers; no new dependency.
* Do not build for a problem nobody has: there is no measurement of owners with many leagues.

## Considered Options

* **A. Keep the list as is.** One answer, all leagues. The page got a button for the form (the part that made it painful); the list is just tall.
* **B. Show the first N in the browser, no API change.** The API still returns all, the page renders the newest 8 and a "Ver todas (25)" button reveals the rest.
* **C. Offset pagination.** `GET /leagues?limit=20&offset=40`, "Carregar mais" appends the next page.
* **D. Keyset (cursor) pagination.** `GET /leagues?limit=20&cursor=<opaque>`; the cursor is the `(created_at, id)` of the last league seen, matching the existing `ORDER BY`. The answer is `{ leagues, nextCursor }`, `nextCursor` null on the last page.
* **E. Search by name** (`?q=`) on top of A or D, a field that appears only past a threshold.
* **F. Cap the number of leagues per owner** (for example 50) so the list is bounded by construction.

## Decision Outcome

Chosen option: **A now, with D as the design to build when an owner passes thirty leagues**, because no one has that many yet and the part that hurt (the form at the end of the list) is already fixed, while D is the only paginated option that stays correct when leagues are created or deleted and that lets D1 stop reading early.

* **Do nothing today.** The leagues page stays one request and one list.
* **Trigger to build D:** an owner with more than 30 leagues exists in production, or the list answer is measured above 30 KB, whichever comes first. The first is checked with one read-only query; no analytics are added for it.
* **When built (D):**
  * `limit` defaults to 20, maximum 50, validated by zod at the route. A bad `limit` or an unreadable `cursor` answers 400.
  * The cursor is `base64url(created_at + '|' + id)`, not signed (it only repeats the sort key of rows the owner may already read; a forged one can only move the window inside the owner's own leagues, because `owner_user_id` stays in the `WHERE`).
  * The query becomes `WHERE owner_user_id = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?+1`; fetching one extra row tells whether there is a next page without a `COUNT`.
  * A migration adds `idx_leagues_owner_created ON leagues (owner_user_id, created_at DESC, id DESC)` so the sort and the stop-early read come from the index. The index on `owner_user_id` alone becomes redundant and is dropped in the same migration.
  * The page uses TanStack `useInfiniteQuery` with a **"Carregar mais" button**, not infinite scroll: a button is reachable by keyboard and screen readers, needs no observer, and the bottom of the page stays reachable. After a create or delete the query is invalidated and the first page reloaded.
  * The first page needs no extra tap, so an owner with fewer than 20 leagues sees what they see today.
* **Search (E) is a separate decision.** Past about 20 leagues a search field helps more than a longer list, but it needs its own query (`LIKE` on `name`, no index help) and its own UI; it is not part of this one.
* **No cap (F).** A cap is a product limit, not a performance fix, and the owner has not asked for one.

### Positive Consequences

* Nothing changes for owners with few leagues, and nothing is built before it is needed.
* When it is built, a page costs a bounded number of rows read, and a page stays correct while leagues come and go.
* The trigger is concrete and cheap to check, so the decision does not depend on someone remembering it.

### Negative Consequences

* An owner who creates dozens of leagues before the trigger is noticed gets the long list until then.
* The migration later has to build a composite index on a table that may already have rows; D1 does this online and the table is small, so the risk is low.
* The cursor is opaque to the client, so a test or a script cannot jump to "page 3".

## Pros and Cons of the Options

### A. Keep the list as is

* Good: zero work, zero risk, nothing to explain to the owner.
* Good: the form no longer depends on the list's length.
* Bad: the page grows linearly with the number of leagues, and so does the answer.
* Bad: D1 reads and sorts all of an owner's leagues on every visit.

### B. Show the first N in the browser

* Good: no API or migration change; one afternoon.
* Good: fixes the page height.
* Bad: the answer and the D1 reads stay unbounded; it hides the problem on the client only.
* Bad: "Ver todas" is an extra tap for exactly the owners who have the most leagues, and a second control to test and keep accessible.

### C. Offset pagination

* Good: the simplest API (`limit`, `offset`) and lets the UI show page numbers.
* Bad: an offset of 40 makes D1 read and discard 40 rows, so deep pages cost more.
* Bad: creating or deleting a league while a page is open shifts the offsets, so a card can appear twice or be skipped.

### D. Keyset (cursor) pagination

* Good: each page reads about `limit + 1` rows from a composite index and stops.
* Good: stable while leagues are created or deleted: the next page starts after the last card seen.
* Good: the cursor repeats the sort key the query already has, so no new ordering rule.
* Bad: no page numbers or "jump to page"; a "Carregar mais" button is the natural control.
* Bad: more moving parts than B: a cursor codec, a migration, `useInfiniteQuery`, and tests for the edges (empty page, a deleted last-seen row, a bad cursor).

### E. Search by name

* Good: the fastest way to a known league once there are many.
* Bad: `LIKE '%q%'` cannot use an index; fine for dozens of rows, not a general answer.
* Bad: needs a field, empty states and a debounce; it is a feature, not the fix for a long list.

### F. Cap the leagues per owner

* Good: bounds the list and the answer by construction, with no pagination at all.
* Bad: it removes something owners can do today; that is the owner's call to make, not an engineering one.
* Bad: a cap that is too low blocks real use, and one high enough to be safe makes pagination equally necessary.

## Open Questions

* Is thirty the right trigger, or should the trigger be lower (for example 20, one page)? It is a judgement; a lower number builds sooner and costs more.
* Should the list also be able to be filtered (search, E) in the same release as pagination, or later?
* Do owners ever archive a league instead of deleting it? If they do, an "active leagues" filter could shorten the list more than pagination would, and would be a separate ADR.
