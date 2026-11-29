# @futmeet/e2e

Mobile end-to-end smoke test (issue #126, ADR 20261129-028). Playwright on Chromium with an iPhone 13 profile and a Pixel 7 profile for the shared-room test.

```bash
npx playwright install --with-deps chromium   # once; or set E2E_CHROME_PATH to a system Chrome
npm run e2e                                   # from the repo root
```

The config starts the API (Node entry on a fresh local D1) and the Vite dev server itself. Environment variables:

| Variable | Default | Use |
|---|---|---|
| `E2E_API_PORT` | 3101 | API port |
| `E2E_WEB_PORT` | 5273 | Vite port |
| `E2E_CHROME_PATH` | unset | Path to a Chrome executable instead of the Playwright download |

Screenshots land in `packages/e2e/test-results/**/attachments` and the HTML report in `packages/e2e/playwright-report`. In CI the `e2e-mobile` job uploads both as an artifact.
