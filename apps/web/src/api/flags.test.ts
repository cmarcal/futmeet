import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import { fetchFlags } from './flags';

describe('flags api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
  });

  it('fetchFlags gets /flags and returns the record', async () => {
    requestMock.mockResolvedValue({ waitlist: true, chat: false });
    await expect(fetchFlags()).resolves.toEqual({ waitlist: true, chat: false });
    expect(requestMock).toHaveBeenCalledWith('/flags', { anonymous: true });
  });

  it('fetchFlags rethrows a failed request', async () => {
    requestMock.mockRejectedValue(new client.ApiError(500, 'INTERNAL_ERROR', 'boom'));
    await expect(fetchFlags()).rejects.toMatchObject({ status: 500 });
  });
});
