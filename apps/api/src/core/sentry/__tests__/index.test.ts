import { describe, it, expect } from 'vitest';
import type { ErrorEvent } from '@sentry/cloudflare';
import { buildSentryOptions, scrubEvent } from '@core/sentry/index.js';

describe('buildSentryOptions', () => {
  it('disables the SDK when the DSN is missing or blank', () => {
    expect(buildSentryOptions({}).dsn).toBeUndefined();
    expect(buildSentryOptions({ SENTRY_DSN: '   ' }).dsn).toBeUndefined();
  });

  it('passes a trimmed DSN through', () => {
    expect(buildSentryOptions({ SENTRY_DSN: ' https://k@o1.ingest.sentry.io/2 ' }).dsn).toBe(
      'https://k@o1.ingest.sentry.io/2'
    );
  });

  it('samples every trace in development and test', () => {
    expect(buildSentryOptions({}).tracesSampleRate).toBe(1);
    expect(buildSentryOptions({ ENVIRONMENT: 'test' }).tracesSampleRate).toBe(1);
  });

  it('samples 10% of traces in preview and production', () => {
    expect(buildSentryOptions({ ENVIRONMENT: 'preview' }).tracesSampleRate).toBe(0.1);
    expect(buildSentryOptions({ ENVIRONMENT: 'production' }).tracesSampleRate).toBe(0.1);
  });

  it('reports the environment name', () => {
    expect(buildSentryOptions({ ENVIRONMENT: 'production' }).environment).toBe('production');
  });

  it('turns every data collection category off', () => {
    const { dataCollection } = buildSentryOptions({});
    expect(dataCollection).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
  });

  it('scrubs events before they are sent', () => {
    expect(buildSentryOptions({}).beforeSend).toBe(scrubEvent);
  });
});

describe('scrubEvent', () => {
  it('drops cookies, headers, query string, body and user but keeps the route and method', () => {
    const event = {
      message: 'boom',
      user: { ip_address: '1.2.3.4' },
      request: {
        method: 'POST',
        url: 'https://futmeet.test/api/v1/rooms',
        cookies: { fm_session: 'secret' },
        headers: { 'x-api-key': 'secret' },
        query_string: 'a=1',
        data: { name: 'Ana' },
      },
    };
    expect(scrubEvent(event as unknown as ErrorEvent)).toEqual({
      message: 'boom',
      request: { method: 'POST', url: 'https://futmeet.test/api/v1/rooms' },
    });
  });

  it('handles events without a request', () => {
    expect(scrubEvent({ message: 'boom', user: { id: '1' } } as unknown as ErrorEvent)).toEqual({
      message: 'boom',
    });
  });
});
