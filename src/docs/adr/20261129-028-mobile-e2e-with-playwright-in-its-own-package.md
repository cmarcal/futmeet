# Mobile end-to-end smoke test with Playwright in its own package

* Status: accepted
* Date: 2026-11-29
* Branch/PR: test/fm-126 (issue #126, epic #128)

## Context and Problem Statement

Unit tests run in jsdom, so nothing exercises the app in a real browser on a phone-sized screen. A manual run (home, waiting room, players, validation, a second phone, priority, game, team count, touch reorder, sort, results) found real problems, and the layout refresh makes regressions likely. The run must be repeatable, cheap on the free CI plan and separate from the unit tests.

## Considered Options

* Playwright as a dev dependency of `apps/web`.
* A new workspace package `packages/e2e` with `@playwright/test`.
* Run against `wrangler dev` with the built web app (one Worker), or against the Vite dev server plus the Node API entry.

## Decision Outcome

Chosen: a new package `packages/e2e` (`@futmeet/e2e`, private) and the Vite dev server plus the Node API entry.

* A separate package keeps Playwright and its browser download out of the web app install and out of turbo `test`, `build` and the `verify` sensors. The package only has `lint`, `typecheck`, a unit `test` for the config builders, and `e2e`. `npm run e2e` at the root runs it.
* The Node entry (`node --import tsx/esm src/server.ts`) uses the same local D1 as the Worker through `getPlatformProxy`, and it needs no web build. The Vite dev server proxies `/api` to it and injects the API key, the same path developers use. The single-Worker setup would test the production shape more closely but needs a web build and the assets binding; that is already covered by the `worker-smoke` job.
* Ports come from `E2E_API_PORT` (default 3101) and `E2E_WEB_PORT` (default 5273) so a run does not clash with a dev server on 3001 or 5173. The Vite proxy target is read from `API_PROXY_TARGET` and falls back to `http://localhost:3001`.
* Config comes from environment variables set by the Playwright config, so no `.dev.vars` is written and no secret is committed. The key and session secret are placeholders for a throwaway local server. The local D1 is reset before each run.
* Projects: `mobile` (iPhone 13 profile on Chromium, 390x844, touch) and `second-device` (Pixel 7), used only by the shared-room test.
* CI installs Chromium with `npx playwright install --with-deps chromium`. Locally `E2E_CHROME_PATH` points at a system Chrome.
* Screenshots are viewport captures attached to the report and written to `packages/e2e/test-results`. There is no pixel comparison.
* The CI job `e2e-mobile` has `continue-on-error: true` until it has proven stable on GitHub runners.

## Consequences

* Good: one command, one browser, about a minute of runtime.
* Good: the unit test jobs and `verify` are unchanged.
* Bad: the dev server is not the production bundle, so a bundling problem would not show up here.
* Good: touch reorder is covered through the drag handle with CDP touch events, and keyboard moves through ArrowUp/ArrowDown on the focused handle (issue #127 is fixed).
* Bad: the app has no not-found page, so the unknown route test only checks that nothing crashes.
