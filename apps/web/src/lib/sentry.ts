import type { Breadcrumb, ErrorEvent } from '@sentry/react';

type SentryModule = typeof import('./sentryClient');

const ID_SEGMENT = /\/[A-Za-z0-9_-]{21}(?=\/|$)/g;
/** The read-only stats link is a bearer token in the path: /shared/<token> (page) or /shared/leagues/<token> (API). */
const SHARE_TOKEN = /(\/shared(?:\/leagues)?\/)[^/?#]+/g;
const SENSITIVE_HEADERS = ['cookie', 'authorization', 'x-api-key'];

let sentryPromise: Promise<SentryModule | undefined> | undefined;

/** Room and game ids are invite links: drop them, and the query and hash, from every URL we send. */
export const scrubUrl = (url: string): string =>
  url
    .replace(/[?#].*$/, '')
    .replace(SHARE_TOKEN, '$1:token')
    .replace(ID_SEGMENT, '/:id');

const scrubField = (data: Record<string, unknown>, key: string): void => {
  const value = data[key];
  if (typeof value === 'string') data[key] = scrubUrl(value);
};

export const scrubBreadcrumb = (breadcrumb: Breadcrumb): Breadcrumb => {
  if (!breadcrumb.data) return breadcrumb;
  const data = { ...breadcrumb.data };
  ['url', 'from', 'to'].forEach((key) => scrubField(data, key));
  return { ...breadcrumb, data };
};

export const scrubEvent = (event: ErrorEvent): ErrorEvent => {
  delete event.user;
  if (event.transaction) event.transaction = scrubUrl(event.transaction);
  if (event.request) {
    const { url, headers } = event.request;
    event.request = {
      ...(url ? { url: scrubUrl(url) } : {}),
      ...(headers
        ? {
            headers: Object.fromEntries(
              Object.entries(headers).filter(
                ([name]) => !SENSITIVE_HEADERS.includes(name.toLowerCase())
              )
            ),
          }
        : {}),
    };
  }
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  return event;
};

/** No DSN means Sentry stays off (local dev, tests, previews without a project). The SDK loads as its own chunk. */
export const initSentry = (): void => {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn || sentryPromise) return;
  sentryPromise = import('./sentryClient')
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: import.meta.env.MODE,
        release: import.meta.env.VITE_SENTRY_RELEASE,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        },
        ignoreErrors: [
          'ResizeObserver loop limit exceeded',
          'ResizeObserver loop completed with undelivered notifications.',
        ],
        denyUrls: [/^chrome-extension:\/\//, /^moz-extension:\/\//],
        beforeSend: scrubEvent,
        beforeBreadcrumb: scrubBreadcrumb,
      });
      return Sentry;
    })
    .catch(() => undefined);
};

export const reportError = (error: unknown, componentStack?: string | null): void => {
  void sentryPromise?.then((Sentry) =>
    Sentry?.captureException(error, {
      contexts: { react: { componentStack: componentStack ?? '' } },
    })
  );
};
