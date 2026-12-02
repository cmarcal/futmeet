import type { ErrorEvent } from '@sentry/cloudflare';
import type { RawEnv } from '@core/config/index.js';

const LIVE_TRACES_SAMPLE_RATE = 0.1;
const FULL_TRACES_SAMPLE_RATE = 1;

/**
 * Removes what identifies a person or carries a credential before an event leaves the Worker: cookies,
 * headers (x-api-key, the session cookie), query string, request body and the user. The route name, method
 * and stack stay, which is what grouping and debugging need.
 */
export const scrubEvent = (event: ErrorEvent): ErrorEvent => {
  const { request, user: _user, ...rest } = event;
  if (!request) return rest;
  const { cookies: _c, headers: _h, query_string: _q, data: _d, ...safeRequest } = request;
  return { ...rest, request: safeRequest };
};

/**
 * Sentry options for the Worker. An unset or blank SENTRY_DSN leaves the SDK disabled, so local runs and
 * tests send nothing. `dataCollection` is fully off (SDK v11 replaces `sendDefaultPii`). Real traffic
 * samples 10% of traces; development and test sample all of them.
 */
export const buildSentryOptions = (env: RawEnv) => {
  const environment = env.ENVIRONMENT ?? 'development';
  const isLive = environment === 'production' || environment === 'preview';
  return {
    dsn: env.SENTRY_DSN?.trim() || undefined,
    environment,
    tracesSampleRate: isLive ? LIVE_TRACES_SAMPLE_RATE : FULL_TRACES_SAMPLE_RATE,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
  };
};
