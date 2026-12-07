import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import { fetchMe, logout, signInUrl } from './auth';

describe('auth api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
  });

  it('fetchMe returns the signed-in user', async () => {
    requestMock.mockResolvedValue({ user: { id: 'u1', name: 'Ana' } });
    await expect(fetchMe()).resolves.toEqual({ id: 'u1', name: 'Ana' });
    expect(requestMock).toHaveBeenCalledWith('/auth/me');
  });

  it('fetchMe returns null for an anonymous visitor', async () => {
    requestMock.mockResolvedValue({ user: null });
    await expect(fetchMe()).resolves.toBeNull();
  });

  it('fetchMe rethrows a failed request', async () => {
    requestMock.mockRejectedValue(new client.ApiError(404, 'AUTH_NOT_AVAILABLE', 'off'));
    await expect(fetchMe()).rejects.toMatchObject({ status: 404 });
  });

  it('logout posts to /auth/logout', async () => {
    requestMock.mockResolvedValue(undefined);
    await expect(logout()).resolves.toBeUndefined();
    expect(requestMock).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
  });

  it('signInUrl points at the API start route', () => {
    expect(signInUrl()).toBe('/api/v1/auth/start');
  });
});
