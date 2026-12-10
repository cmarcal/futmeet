import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Breadcrumb, ErrorEvent } from '@sentry/react';
import { scrubBreadcrumb, scrubEvent, scrubUrl } from './sentry';

const ID = 'V1StGXR8_Z5jdHi6B-myT';

const asEvent = (event: object): ErrorEvent => event as unknown as ErrorEvent;

describe('scrubUrl', () => {
  it('drops the read-only share token from the page and the API route', () => {
    const token = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v';
    expect(scrubUrl(`https://futmeet.app/shared/${token}`)).toBe(
      'https://futmeet.app/shared/:token'
    );
    expect(scrubUrl(`/api/v1/shared/leagues/${token}?a=1`)).toBe('/api/v1/shared/leagues/:token');
  });

  it('replaces a 21 character id segment with :id', () => {
    expect(scrubUrl(`https://futmeet.app/game/${ID}`)).toBe('https://futmeet.app/game/:id');
  });

  it('replaces ids in the middle of a path', () => {
    expect(scrubUrl(`/api/v1/rooms/${ID}/players`)).toBe('/api/v1/rooms/:id/players');
  });

  it('drops the query string and the hash', () => {
    expect(scrubUrl('/results?name=Ana#top')).toBe('/results');
  });

  it('keeps ordinary segments', () => {
    expect(scrubUrl('/waiting-room/short')).toBe('/waiting-room/short');
  });
});

describe('scrubBreadcrumb', () => {
  it('returns a breadcrumb without data unchanged', () => {
    const breadcrumb: Breadcrumb = { category: 'ui.click', message: 'button' };
    expect(scrubBreadcrumb(breadcrumb)).toBe(breadcrumb);
  });

  it('scrubs url, from and to and leaves other fields', () => {
    const result = scrubBreadcrumb({
      category: 'navigation',
      data: {
        from: `/game/${ID}`,
        to: `/results/${ID}?x=1`,
        url: `/api/v1/games/${ID}`,
        status_code: 200,
      },
    });
    expect(result.data).toEqual({
      from: '/game/:id',
      to: '/results/:id',
      url: '/api/v1/games/:id',
      status_code: 200,
    });
  });

  it('does not mutate the original breadcrumb', () => {
    const data = { url: `/game/${ID}` };
    scrubBreadcrumb({ data });
    expect(data.url).toBe(`/game/${ID}`);
  });
});

describe('scrubEvent', () => {
  it('removes the user', () => {
    const event = asEvent({ user: { id: '1', username: 'Ana' } });
    expect(scrubEvent(event).user).toBeUndefined();
  });

  it('scrubs the transaction name', () => {
    const event = asEvent({ transaction: `/game/${ID}` });
    expect(scrubEvent(event).transaction).toBe('/game/:id');
  });

  it('keeps only the scrubbed url and the non sensitive headers of the request', () => {
    const event = asEvent({
      request: {
        url: `https://futmeet.app/game/${ID}?token=abc`,
        query_string: 'token=abc',
        cookies: { session: 'secret' },
        data: { name: 'Ana' },
        headers: {
          Cookie: 'session=secret',
          Authorization: 'Bearer x',
          'X-Api-Key': 'key',
          'User-Agent': 'jsdom',
        },
      },
    });
    expect(scrubEvent(event).request).toEqual({
      url: 'https://futmeet.app/game/:id',
      headers: { 'User-Agent': 'jsdom' },
    });
  });

  it('handles a request with neither url nor headers', () => {
    const event = asEvent({ request: { query_string: 'a=1' } });
    expect(scrubEvent(event).request).toEqual({});
  });

  it('scrubs breadcrumbs', () => {
    const event = asEvent({ breadcrumbs: [{ data: { url: `/game/${ID}` } }] });
    expect(scrubEvent(event).breadcrumbs?.[0]?.data?.url).toBe('/game/:id');
  });

  it('returns an event with nothing to scrub', () => {
    const event = asEvent({ message: 'boom' });
    expect(scrubEvent(event)).toEqual({ message: 'boom' });
  });
});

describe('initSentry and reportError', () => {
  const init = vi.fn();
  const captureException = vi.fn();

  const load = async () => {
    vi.resetModules();
    vi.doMock('@sentry/react', () => ({ init, captureException }));
    return import('./sentry');
  };

  beforeEach(() => {
    init.mockReset();
    captureException.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.doUnmock('@sentry/react');
  });

  it('stays off and reports nothing without a DSN', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', '');
    const { initSentry, reportError } = await load();
    initSentry();
    reportError(new Error('boom'));
    await Promise.resolve();
    expect(init).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('initialises once with private defaults when a DSN is set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@example.ingest.sentry.io/1');
    vi.stubEnv('VITE_SENTRY_RELEASE', 'abc123');
    const { initSentry, scrubEvent: scrub, scrubBreadcrumb: scrubCrumb } = await load();
    initSentry();
    initSentry();
    await vi.waitFor(() => expect(init).toHaveBeenCalledTimes(1));
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://key@example.ingest.sentry.io/1',
        release: 'abc123',
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        }),
        beforeSend: scrub,
        beforeBreadcrumb: scrubCrumb,
      })
    );
  });

  it('reports an error with its component stack once initialised', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@example.ingest.sentry.io/1');
    const { initSentry, reportError } = await load();
    const error = new Error('boom');
    initSentry();
    reportError(error, 'in Foo');
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
    expect(captureException).toHaveBeenCalledWith(error, {
      contexts: { react: { componentStack: 'in Foo' } },
    });
  });

  it('sends an empty component stack when none is given', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@example.ingest.sentry.io/1');
    const { initSentry, reportError } = await load();
    initSentry();
    reportError(new Error('boom'), null);
    await vi.waitFor(() => expect(captureException).toHaveBeenCalledTimes(1));
    expect(captureException.mock.calls[0]?.[1]).toEqual({
      contexts: { react: { componentStack: '' } },
    });
  });

  it('does not throw when the SDK chunk fails to load', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@example.ingest.sentry.io/1');
    vi.resetModules();
    vi.doMock('@sentry/react', () => {
      throw new Error('chunk blocked');
    });
    const { initSentry, reportError } = await import('./sentry');
    initSentry();
    reportError(new Error('boom'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(captureException).not.toHaveBeenCalled();
  });
});
