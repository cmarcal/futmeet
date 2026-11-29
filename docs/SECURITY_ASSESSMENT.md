# Security Assessment – FutMeet (client-only MVP)

This document summarizes a **cybersecurity review** focused on XSS, injection, and client-side data handling. The app currently uses **localStorage** (via Zustand persist) as temporary storage; the assessment assumes migration to a backend later.

---

## 1. Attack vectors considered

### 1.1 Cross-Site Scripting (XSS)

| Vector | Description | Status |
|--------|-------------|--------|
| **Stored XSS via player/team names** | Attacker enters `<script>alert(1)</script>` or similar as player name; data is persisted to localStorage and re-rendered. | **Mitigated** – React escapes all text in JSX (e.g. `{player.name}`, `{team.name}`). No `dangerouslySetInnerHTML`, `innerHTML`, or `eval()` used. |
| **Reflected XSS via URL** | Attacker sends link with malicious `gameId` or `roomId` in path (e.g. `/game/<script>...`). | **Mitigated** – `gameId`/`roomId` are validated with `isValidGameId()` (regex `^[A-Za-z0-9_-]{21}$`) before use; invalid IDs trigger `<Navigate to="/" />`. |
| **DOM-based XSS** | User-controlled data is written into HTML/attributes in an unsafe way. | **Mitigated** – All user-derived content is rendered as React text or passed to `encodeURIComponent` (WhatsApp share URL). |
| **Attribute injection** | e.g. `aria-label="Remover ${player.name}"` – if `player.name` contained `" onclick="..."`, could break attribute. | **Mitigated** – React escapes attribute values. Malicious quotes become literal text. |

### 1.2 Malicious JavaScript injection (other sinks)

- **No** `eval()`, `new Function()`, or `setTimeout/setInterval` with string code.
- **No** `dangerouslySetInnerHTML` or raw `innerHTML`.
- **No** dynamic `<script>` or `document.write` from user input.
- **No** `javascript:` or `data:` URLs built from user input – only `https://wa.me/?text=...` with `encodeURIComponent(shareText)`.

### 1.3 Open redirect / navigation

- All `navigate()` calls use either:
  - App-generated IDs (`generateGameId()`), or
  - Validated route params (`gameId`/`roomId` from `useParams` after `isValidGameId()`).
- No user-supplied URLs used for redirects or `window.open` (except the fixed WhatsApp URL with encoded text).

### 1.4 localStorage tampering

- A user can open DevTools and overwrite `futmeet-games-storage` with arbitrary JSON.
- **Impact**: Corrupted or malicious data (e.g. very long names, special characters) is **rehydrated** into the store and rendered.
- **Mitigation**: React still escapes when rendering; no execution of script. Rehydration does type-fixing (e.g. `timestamp`); it does not sanitize HTML. Adding **input validation/sanitization** at the schema layer (e.g. reject/sanitize names with `<`, `>`) is recommended for **defense in depth** and to avoid broken layout/attributes from odd characters.

### 1.5 SSRF (Server-Side Request Forgery)

- **N/A** for current client-only app – no server-side requests. When you add a backend, ensure that any server-side fetch/redirect uses allowlists and never forwards user-controlled URLs.

### 1.6 Other

- **ErrorFallback**: Displays `getErrorMessage(error)` (fixed app strings) and `error.name`. No user-controlled content rendered.
- **SkipLink**: Static `href="#main-content"` – safe.
- **Team names**: Generated in code (`Time 1`, `Time 2`, …) – not user input.

---

## 2. Summary

- **XSS**: Mitigated by React’s default escaping, validated route params, and no unsafe HTML/script sinks.
- **Injection**: No `eval`/innerHTML; external URL built with `encodeURIComponent`.
- **Navigation**: Only validated or generated IDs.
- **localStorage**: Tampering can only affect data shown in the same origin; rendering remains safe. Schema-level sanitization/validation is recommended for robustness.

---

## 2.1 Browser authentication and abuse limits (API)

| Concern | Status |
|---------|--------|
| **API key in the web bundle** | **Mitigated** – the key has no `VITE_` prefix. The dev server and the production reverse proxy add `x-api-key` server-side, so the browser never holds it. |
| **Room/game creation abuse** | **Mitigated (partially)** – four Workers Rate Limiting bindings, each a 60 second window: `RL_CREATE` caps `POST /rooms` and `POST /rooms/:roomId/start` at 10 per IP (always keyed by IP, so minting new sessions does not add budget), `RL_GLOBAL` caps all other routes at 120, per session cookie when present and per IP otherwise, `RL_SESSION` caps `POST /session` at 10 per IP, and `RL_READY` caps `/ready` at 30 per IP. The numbers live in `wrangler.toml`. Writes from an `Origin` outside `ALLOWED_ORIGINS` get 403. |
| **Residual risk** | The cookie proves "this browser called `/session`", not user identity; a script can do the same within the `/session` budget, and each new session gets its own global budget, but not its own creation budget. Distributed callers with many IPs are not stopped. The binding counts per Cloudflare location and syncs counts in the background, so a limit is approximate: a client can exceed it, and the same client reaching two locations gets a budget in each. Treat it as abuse protection, not as an exact counter. Windows are fixed at 60 seconds and the 429 carries `retry-after: 60` without a remaining or reset header. If a binding is missing (Node entry, or a deploy that forgot it) the Worker logs one warning and does not enforce that budget; the Node entry uses an in-memory counter instead. `TRUST_PROXY=true` must only be set behind a proxy that overwrites `X-Forwarded-For`; on Workers `cf-connecting-ip` is set by Cloudflare. A zone-level WAF rate limiting rule for `POST /session` and the create routes would stop that traffic before it reaches the Worker; it is not set up yet. |

Decision and alternatives: `src/docs/adr/20260406-003-proxy-injected-api-key-and-rate-limiting.md`; the move to the Workers binding is in `src/docs/adr/20261129-022-workers-rate-limiting-binding.md`. Superseded for browsers by `src/docs/adr/20260406-011-static-web-with-api-issued-session-cookie.md`.

### 2.2 Security layer implementation (Hono, Web Crypto)

The security layer in `apps/api/src/core/security` runs on Hono and uses only Web Crypto (no `node:crypto`), so it works unchanged on Cloudflare Workers. Decision record: `src/docs/adr/20261128-017-web-crypto-security-layer.md`.

| Area | Implementation |
|------|----------------|
| **Session cookie** | `fm_session=<id>.<expSeconds>.<hmac>`: a 16-byte random id (`crypto.getRandomValues`), an expiry, and an HMAC-SHA256 (`crypto.subtle`) over `<id>.<exp>`, base64url encoded. Attributes: `HttpOnly; Secure` (not in development or test) `; SameSite=Lax; Path=/; Max-Age`. The format is byte-for-byte the one the old `node:crypto` code produced; test vectors generated from that code are pinned in `session.test.ts`, so sessions survive the cutover when `SESSION_SECRET` is kept. |
| **Signature check** | `crypto.subtle.verify`, which compares in constant time. The signature must be canonical base64url of 32 bytes; anything else is rejected before any crypto work. Expiry is checked after the signature. |
| **API key** | Compared in constant time by MACing both values with a random per-call key and comparing the MACs with `subtle.verify`, so differing lengths do not leak through timing. |
| **Order** | Secret check (first request only), security headers, CORS, rate limit, origin check, auth. Unauthenticated floods are throttled before auth; a foreign `Origin` on a write gets `403 FORBIDDEN_ORIGIN` before any credential is read. `/health`, `/ready` and `POST /api/v1/session` skip auth. |
| **Production secrets** | The placeholder and minimum-length rules (`SESSION_SECRET` 32, `API_KEY` 24) run lazily on the first request and are cached per isolate once they pass; a bad secret answers 500 on every request and never serves traffic. The Node entry runs them once at startup to fail fast. Nothing runs at module load, as Workers forbid global-scope work. |
| **CSP** | `default-src 'none'; frame-ancestors 'none'` on API responses in production. It is correct for JSON. When one Worker also serves the SPA, static assets are served by the assets binding and do not pass through this app, so the SPA needs its own, looser policy (set where the assets are configured, in the deploy issue). |
| **CORS** | Kept with `ALLOWED_ORIGINS`, credentials, `GET/POST/PATCH/DELETE`, `maxAge: 600`. In a same-origin deployment browsers do not use CORS, but they do send `Origin` on writes, so the same list is the origin-check allow-list and must contain the site's own origin. Cross-origin access is needed only for local development (`http://localhost:5173`). |

---

## 3. Recommendations (now and when you add a backend)

1. **Now (defense in depth)**  
   - In the **player name schema**, reject or sanitize characters that could be used in HTML/script (e.g. `<`, `>`), and keep length limits. This protects against future code changes and odd characters in attributes (e.g. `aria-label`).

2. **When you add a backend**  
   - **Content-Security-Policy (CSP)** header to restrict script sources and reduce impact of any future XSS.  
   - **Validate and sanitize** all inputs on the server; never trust client/localStorage alone.  
   - **Authentication/authorization** – protect game/room resources by user/session.  
   - **Rate limiting** and **CSRF** protection for state-changing requests.  
   - **Secure headers**: e.g. `X-Content-Type-Options: nosniff`, `X-Frame-Options`, and HTTPS only.

3. **Optional**  
   - Add a **small test** that submits names containing `<script>`, `"onclick="`, etc., and asserts they are rendered as plain text (no execution). This documents the threat and guards against regressions.

---

## 4. How to reproduce checks

- **Route param validation**: Open `/game/../../../etc/passwd` or `/game/<script>alert(1)</script>` – app should redirect to `/`.  
- **Stored “XSS”**: Add a player with name `<script>alert(1)</script>` (if allowed by schema) or inject it via DevTools into `localStorage['futmeet-games-storage']`; reload – the string should appear as text, not run.  
- **WhatsApp share**: Add a player with `" test "` and share – URL should be encoded and not change navigation or execute script.
