import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { request, ApiError } from './client';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('api client', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses a 200 JSON response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }));
    await expect(request('/x')).resolves.toEqual({ ok: true });
  });

  it('parses a 201 JSON response', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ gameId: 'abc' }, 201));
    await expect(request('/games', { method: 'POST' })).resolves.toEqual({ gameId: 'abc' });
  });

  it('returns undefined on 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request('/x', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('returns undefined on an empty 200 body', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 200 }));
    await expect(request('/x')).resolves.toBeUndefined();
  });

  it('throws ApiError with status and code from the error body', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'GAME_NOT_FOUND', message: 'Game not found' }, 404)
    );
    const error = await request('/games/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'GAME_NOT_FOUND', message: 'Game not found' });
  });

  it('falls back to a generic message for a non-JSON error body', async () => {
    fetchMock.mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 }));
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 502,
      code: 'UNKNOWN_ERROR',
      message: 'Request failed with status 502',
    });
  });

  it('falls back when the JSON error body lacks code and message', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ foo: 1 }, 500));
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 500, code: 'UNKNOWN_ERROR' });
  });

  it('throws ApiError with status 0 on network failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const error = await request('/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('revives player timestamps into Date and keeps missing notes undefined', async () => {
    fetchMock.mockResolvedValue(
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

  it('prefixes the path, sends a JSON body and the content-type header', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await request('/games/abc/players', { method: 'POST', body: { name: 'Ana' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/games/abc/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name":"Ana"}',
    });
  });

  it('defaults to GET without a body or headers', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));
    await request('/games/abc');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/games/abc', {
      method: 'GET',
      headers: undefined,
      body: undefined,
    });
  });
});
