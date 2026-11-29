import { describe, it, expect } from 'vitest';
import { ERROR_MESSAGES, getErrorMessage } from './errorMessages';

describe('getErrorMessage', () => {
  it('maps storage and quota errors', () => {
    expect(getErrorMessage(new Error('Storage is full'))).toBe(ERROR_MESSAGES.STORAGE_ERROR);
    expect(getErrorMessage(new Error('quota exceeded'))).toBe(ERROR_MESSAGES.STORAGE_ERROR);
  });

  it('maps network and fetch errors', () => {
    expect(getErrorMessage(new Error('Network down'))).toBe(ERROR_MESSAGES.NETWORK_ERROR);
    expect(getErrorMessage(new Error('failed to fetch'))).toBe(ERROR_MESSAGES.NETWORK_ERROR);
  });

  it('falls back to the unknown message', () => {
    expect(getErrorMessage(new Error('x'))).toBe(ERROR_MESSAGES.UNKNOWN_ERROR);
    expect(getErrorMessage('x')).toBe(ERROR_MESSAGES.UNKNOWN_ERROR);
  });

  it('has a daily limit message only for the quota code', () => {
    expect(ERROR_MESSAGES.D1_QUOTA_EXCEEDED).toContain('limite de uso');
    expect(ERROR_MESSAGES.SERVICE_UNAVAILABLE).not.toContain('limite de uso');
    expect(ERROR_MESSAGES.SERVICE_UNAVAILABLE).toContain('temporariamente indisponível');
  });
});
