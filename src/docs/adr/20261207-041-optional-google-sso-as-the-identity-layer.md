# Optional Google sign-in is the identity layer, and D1 keeps only the Google id

* Status: accepted
* Date: 2026-12-07
* Branch/PR: docs/adr-google-sso (issue #245, part of #197)

## Context and Problem Statement

Recurring games (issue #197) need something a group can hang on to: a person who owns it. Today there are no accounts. Browsers hold the anonymous `fm_session` cookie, rooms have no owner and every room route is open to whoever has the link (ADR 20260406-011, ADR 20261204-038). Issue #197 listed three options (the group link as the key, a host tied to the cookie, real accounts) and kept the work on hold. How do we add an identity without breaking the "open a link and play in seconds" goal, and without storing personal data we do not need?

## Decision Drivers

* Anonymous use must keep working unchanged: the link a friend opens is the product (ADR 20261204-038).
* A cookie alone is lost on a new phone or cleared storage, so it cannot own a group (issue #197).
* Store as little personal data as possible: no name, email, avatar or provider tokens in D1.
* Security-sensitive code (OAuth, ID token checks) should not be hand-rolled by a single maintainer if a small, maintained library does it.
* Cloudflare free plan: anonymous traffic must not pay extra D1 reads (ADR 20261129-024).
* The first step must be small and shippable behind a flag that is off by default, with nothing using the user yet.

## Considered Options

* **A. Group link as the key.** No login; whoever has the link can start the next game.
* **B. Host identity tied to the `fm_session` cookie.** The creating browser owns the group.
* **C. Optional Google sign-in (SSO only), anonymous use unchanged.**
* **D. Full accounts** (email and password, or several providers) required for everything.

## Decision Outcome

Chosen option: **C, optional Google sign-in**, because it gives a durable owner across devices with no passwords, while rooms stay open to anonymous players exactly as today. The details:

* **Optional and additive.** The anonymous flow, the `fm_session` cookie and every existing route do not change. Login is only needed by features that need an owner (recurring games, later). This amends ADR 20260406-011 and ADR 20261204-038, which assumed no accounts, only by adding an optional layer.
* **Google only** for now, behind the feature flag `auth` (neutral on purpose, so a second provider needs no new flag), off by default (ADR 20261205-040). Every auth route answers 404 while the flag is off, and the API starts with the flag off and no Google secrets present, so CI never needs them.
* **Library, not hand-rolled OIDC.** A small OAuth client that runs on Workers (`arctic`, verified in the API PR by bundling the Worker) does the authorization code flow with PKCE and reads the ID token. This extends the Web Crypto layer of ADR 20261128-017 without replacing it.
* **Third parties live in `core`, behind an interface.** `core/auth` defines `AuthProvider` (`id`, `createAuthorizationUrl`, `fetchProfile`) and `core/auth/google.ts` is the only file that imports `arctic` or knows Google. `modules/auth` depends on the interface only and never names a provider: its flag, routes, tables and errors are provider-neutral, and `composition.ts` picks the provider from config. A second provider is a new file in `core/auth` plus config, with no change to the module.
* **D1 sessions table, separate cookie.** A new cookie `fm_auth` (`HttpOnly; Secure; SameSite=Lax; Path=/`) carries a random session id backed by a `sessions` row. `fm_session` is untouched. `Lax` and not `Strict`, because `Strict` drops the cookie on the redirect back from Google. The OAuth `state` and PKCE verifier live in a separate 10-minute HttpOnly cookie, cleared after the callback.
* **Session lifetime.** 30 days, sliding, refreshed at most once a day so a request does not write on every call. The 30 days are fixed (`AUTH_SESSION_TTL_SECONDS`) and independent of `SESSION_TTL_SECONDS`, which only sets the anonymous `fm_session` lifetime. Logout deletes the row. Expired rows are cleaned up lazily. Only authenticated requests pay the D1 read.
* **D1 keeps only `users(id uuid, provider, subject, created_at)`, unique on `(provider, subject)`.** The subject is the provider's stable id (the OpenID Connect `sub`) and `provider` keeps two providers' ids apart. No name, email, avatar or provider tokens. The scopes are `openid profile`; the email scope is never requested.
* **The display name is not stored.** It is read from the Google ID token at login and carried in the signed HttpOnly `fm_auth` payload, so it lives in the browser and refreshes on each login. The web app calls `GET /api/v1/auth/me` and keeps the result in memory (TanStack Query cache), never in localStorage.
* **CSRF.** An `Origin` match check on authenticated non-GET requests, answering 403 otherwise. One Worker serves the web and the API from the same origin (ADR 20261129-026), so the check is cheap and no token machinery is needed.
* **Routes.** `GET /api/v1/auth/start`, `GET /api/v1/auth/callback`, `POST /api/v1/auth/logout` and `GET /api/v1/auth/me`, which answers `{ user: null }` (not 401) to anonymous visitors.
* **Out of scope here.** Linking users to rooms, claiming existing rooms, groups, and who may edit a player list. Those stay open in issue #197.

Work is split into the API issue (#246), the web issue (#247) and the Google Cloud setup wizard (#248).

### Positive Consequences

* A durable identity across devices without passwords or reset flows.
* Anonymous players and every current route are unaffected.
* Nothing personal sits in D1; a database leak exposes only opaque Google ids.
* Real logout and revocation through the sessions table.

### Negative Consequences

* A dependency on Google for login, and a Google Cloud OAuth client the owner must create and keep (manual step, issue #248).
* The name is only as fresh as the last login, and it is gone if the cookie is cleared until the next sign-in.
* One extra D1 read per authenticated request, and a `sessions` table that needs lazy cleanup.
* Users without a Google account cannot own a group until another provider is added.
* A later feature that needs the email (for example invites) will need a new scope and a new decision.

## Pros and Cons of the Options

### A. Group link as the key

* Good, because there is nothing to build and no login.
* Bad, because the link is the only protection: anyone who finds it can add a game or change the list.

### B. Host identity tied to the `fm_session` cookie

* Good, because there is no login and no new data.
* Bad, because the group is lost when the host changes device or clears cookies, and `fm_session` is not tied to a person (ADR 20261204-038).

### C. Optional Google sign-in

* Good, because it solves ownership with minimal stored data and keeps the casual flow intact.
* Good, because it ships behind a flag with no feature depending on it yet.
* Bad, because it adds a provider dependency and security-sensitive code, which the library and the review gate contain.

### D. Full accounts

* Good, because it covers every user and provider.
* Bad, because passwords, resets, verification and email delivery are a large step for a casual app and change the security model (ADR 20261128-017) far more than a single SSO provider does.
