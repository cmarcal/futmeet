import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Room } from '../types';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const noContent = () => new Response(null, { status: 204 });

const SESSION_URL = '/api/v1/session';

describe('api client', () => {
  const fetchMock = vi.fn();
  let request: typeof import('./client').request;
  let ApiError: typeof import('./client').ApiError;
  let apiUrl: typeof import('./client').apiUrl;

  const load = async () => {
    vi.resetModules();
    ({ request, ApiError, apiUrl } = await import('./client'));
  };

  /** Answers POST /session with 204 and every other call with `handler`. */
  const route = (handler: (url: string) => Response | Promise<Response>) => {
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/session') ? noContent() : handler(url)
    );
  };

  const callsTo = (suffix: string) =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith(suffix));

  beforeEach(async () => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('VITE_API_URL', '');
    await load();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('parses a 200 JSON response', async () => {
    route(() => jsonResponse({ ok: true }));
    await expect(request('/x')).resolves.toEqual({ ok: true });
  });

  it('parses a 201 JSON response', async () => {
    route(() => jsonResponse({ gameId: 'abc' }, 201));
    await expect(request('/games', { method: 'POST' })).resolves.toEqual({ gameId: 'abc' });
  });

  it('returns undefined on 204', async () => {
    route(() => noContent());
    await expect(request('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('returns undefined on an empty 200 body', async () => {
    route(() => new Response('', { status: 200 }));
    await expect(request('/x')).resolves.toBeUndefined();
  });

  it('throws ApiError with status and code from the error body', async () => {
    route(() => jsonResponse({ code: 'GAME_NOT_FOUND', message: 'Game not found' }, 404));
    const error = await request('/games/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'GAME_NOT_FOUND', message: 'Game not found' });
  });

  it('falls back to a generic message for a non-JSON error body', async () => {
    route(() => new Response('<html>bad gateway</html>', { status: 502 }));
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
      message: 'Request failed with status 502',
    });
  });

  it('falls back when the JSON error body lacks code and message', async () => {
    route(() => jsonResponse({ foo: 1 }, 500));
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 500, code: 'UNKNOWN_ERROR' });
  });

  it('throws ApiError with status 0 on network failure', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/session')) return noContent();
      throw new TypeError('Failed to fetch');
    });
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('revives player timestamps into Date and keeps missing notes undefined', async () => {
    route(() =>
      jsonResponse({
        players: [
          { id: '1', timestamp: '2026-01-02T03:04:05.000Z', notes: null },
          { id: '2', timestamp: '2026-01-02T03:04:06.000Z' },
        ],
      })
    );
    const result = await request<{ players: { timestamp: Date; notes?: string }[] }>('/x');
    expect(result.players[0].timestamp).toBeInstanceOf(Date);
    expect(result.players[0].timestamp.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(result.players[0].notes).toBeUndefined();
    expect(result.players[1].notes).toBeUndefined();
  });

  it('revives createdAt into Date', async () => {
    route(() => jsonResponse({ id: 'r1', players: [], createdAt: '2026-01-02T03:04:05.000Z' }));
    const result = await request<Room>('/x');
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.createdAt.toISOString()).toBe('2026-01-02T03:04:05.000Z');
  });

  it('prefixes the path, sends a JSON body and includes credentials', async () => {
    route(() => jsonResponse({}));
    await request('/games/abc/players', { method: 'POST', body: { name: 'Ana' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/games/abc/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"Ana"}',
      credentials: 'include',
    });
  });

  it('defaults to GET without a body or headers', async () => {
    route(() => jsonResponse({}));
    await request('/games/abc');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/games/abc', {
      method: 'GET',
      headers: undefined,
      body: undefined,
      credentials: 'include',
    });
  });

  it('never sends an x-api-key header', async () => {
    route(() => jsonResponse({}));
    await request('/games/abc', { method: 'POST', body: {} });
    for (const [, init] of fetchMock.mock.calls) {
      expect(JSON.stringify(init)).not.toMatch(/api-key/i);
    }
  });

  describe('base URL', () => {
    it('uses a relative path when VITE_API_URL is unset', async () => {
      route(() => jsonResponse({}));
      await request('/x');
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([SESSION_URL, '/api/v1/x']);
    });

    it('prefixes VITE_API_URL and trims trailing slashes', async () => {
      vi.stubEnv('VITE_API_URL', 'https://api.example.com//');
      await load();
      route(() => jsonResponse({}));
      await request('/x');
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
        'https://api.example.com/api/v1/session',
        'https://api.example.com/api/v1/x',
      ]);
    });
  });

  describe('anonymous requests', () => {
    it('sends no session call and no 401 refresh', async () => {
      route(() => jsonResponse({ auth: true }));
      await expect(request('/flags', { anonymous: true })).resolves.toEqual({ auth: true });
      expect(callsTo('/session')).toHaveLength(0);
      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/v1/flags']);
    });

    it('does not create a session when the answer is 401', async () => {
      route(() => jsonResponse({ code: 'UNAUTHORIZED', message: 'no' }, 401));
      await expect(request('/flags', { anonymous: true })).rejects.toMatchObject({ status: 401 });
      expect(callsTo('/session')).toHaveLength(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('apiUrl', () => {
    it('builds a relative URL when VITE_API_URL is unset', () => {
      expect(apiUrl('/auth/start')).toBe('/api/v1/auth/start');
    });

    it('prefixes VITE_API_URL and trims trailing slashes', async () => {
      vi.stubEnv('VITE_API_URL', 'https://api.example.com//');
      await load();
      expect(apiUrl('/auth/start')).toBe('https://api.example.com/api/v1/auth/start');
    });
  });

  describe('session', () => {
    it('creates the session with POST and credentials before the first call', async () => {
      route(() => jsonResponse({}));
      await request('/x');
      expect(fetchMock.mock.calls[0]).toEqual([
        SESSION_URL,
        { method: 'POST', credentials: 'include' },
      ]);
    });

    it('creates the session once for concurrent and later requests', async () => {
      route(() => jsonResponse({}));
      await Promise.all([request('/a'), request('/b'), request('/c')]);
      await request('/d');
      expect(callsTo('/session')).toHaveLength(1);
    });

    it('on 401 creates a new session and retries once', async () => {
      let attempts = 0;
      route(() =>
        attempts++ === 0
          ? jsonResponse({ code: 'UNAUTHORIZED', message: 'x' }, 401)
          : jsonResponse({ ok: 1 })
      );
      await expect(request('/x')).resolves.toEqual({ ok: 1 });
      expect(callsTo('/session')).toHaveLength(2);
      expect(callsTo('/x')).toHaveLength(2);
    });

    it('surfaces a second 401 as ApiError without a third attempt', async () => {
      route(() => jsonResponse({ code: 'UNAUTHORIZED', message: 'nope' }, 401));
      const error = await request('/x').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
      expect(callsTo('/x')).toHaveLength(2);
    });

    it('refreshes the session once when concurrent requests all get 401', async () => {
      const seen = new Set<string>();
      route((url) => {
        const first = !seen.has(url);
        seen.add(url);
        return first ? jsonResponse({ code: 'UNAUTHORIZED', message: 'x' }, 401) : jsonResponse({});
      });
      await Promise.all([request('/a'), request('/b')]);
      expect(callsTo('/session')).toHaveLength(2);
    });

    it('surfaces a failed session creation as ApiError and retries it on the next call', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ code: 'RATE_LIMITED', message: 'Too many' }, 429)
      );
      const error = await request('/x').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 429, code: 'RATE_LIMITED' });
      expect(callsTo('/x')).toHaveLength(0);

      route(() => jsonResponse({ ok: true }));
      await expect(request('/x')).resolves.toEqual({ ok: true });
      expect(callsTo('/session')).toHaveLength(2);
    });

    it('surfaces a network failure during session creation as ApiError', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const error = await request('/x').catch((e: unknown) => e);
      expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    });
  });
});
