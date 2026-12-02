import { describe, it, expect } from 'vitest';
import { ApiError } from '../api/client';
import {
  isNotFoundError,
  isRoomStartedError,
  getApiErrorMessage,
  getApiErrorKind,
  getApiErrorTitle,
} from './apiErrors';
import { ERROR_MESSAGES } from './errorMessages';

describe('apiErrors', () => {
  it('treats 404 and 400 as not found', () => {
    expect(isNotFoundError(new ApiError(404, 'GAME_NOT_FOUND', 'x'))).toBe(true);
    expect(isNotFoundError(new ApiError(400, 'BAD_REQUEST', 'x'))).toBe(true);
  });

  it('does not treat other errors as not found', () => {
    expect(isNotFoundError(new ApiError(500, 'X', 'x'))).toBe(false);
    expect(isNotFoundError(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(false);
    expect(isNotFoundError(new Error('x'))).toBe(false);
    expect(isNotFoundError(null)).toBe(false);
  });

  it('recognizes the room already started rejection', () => {
    expect(isRoomStartedError(new ApiError(409, 'ROOM_ALREADY_STARTED', 'x'))).toBe(true);
    expect(isRoomStartedError(new ApiError(409, 'OTHER', 'x'))).toBe(false);
    expect(isRoomStartedError(new ApiError(500, 'ROOM_ALREADY_STARTED', 'x'))).toBe(false);
    expect(isRoomStartedError(new Error('x'))).toBe(false);
    expect(getApiErrorMessage(new ApiError(409, 'ROOM_ALREADY_STARTED', 'x'))).toBe(
      ERROR_MESSAGES.ROOM_ALREADY_STARTED
    );
  });

  it('maps errors to user messages', () => {
    expect(getApiErrorMessage(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(
      ERROR_MESSAGES.NETWORK_ERROR
    );
    expect(getApiErrorMessage(new ApiError(404, 'X', 'x'))).toBe(ERROR_MESSAGES.GAME_NOT_FOUND);
    expect(getApiErrorMessage(new ApiError(400, 'X', 'x'))).toBe(ERROR_MESSAGES.VALIDATION_ERROR);
    expect(getApiErrorMessage(new ApiError(500, 'X', 'x'))).toBe(ERROR_MESSAGES.UNKNOWN_ERROR);
    expect(getApiErrorMessage(new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).toBe(
      ERROR_MESSAGES.SERVICE_UNAVAILABLE
    );
    expect(getApiErrorMessage(new ApiError(200, 'SERVICE_UNAVAILABLE', 'x'))).toBe(
      ERROR_MESSAGES.SERVICE_UNAVAILABLE
    );
    expect(getApiErrorMessage(new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x'))).toBe(
      ERROR_MESSAGES.D1_QUOTA_EXCEEDED
    );
    expect(getApiErrorMessage(new ApiError(503, 'SOMETHING_ELSE', 'x'))).toBe(
      ERROR_MESSAGES.SERVICE_UNAVAILABLE
    );
    expect(getApiErrorMessage(new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).not.toBe(
      ERROR_MESSAGES.D1_QUOTA_EXCEEDED
    );
    expect(getApiErrorMessage(new Error('x'))).toBe(ERROR_MESSAGES.UNKNOWN_ERROR);
  });

  it('classifies errors and gives each a short title', () => {
    expect(getApiErrorKind(new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x'))).toBe('quota');
    expect(getApiErrorKind(new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).toBe('unavailable');
    expect(getApiErrorKind(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe('network');
    expect(getApiErrorKind(new Error('x'))).toBe('generic');
    expect(getApiErrorTitle(new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x'))).toBe(
      'Limite diário atingido'
    );
    expect(getApiErrorTitle(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe('Sem conexão');
    expect(getApiErrorTitle(new Error('x'))).toBe('Algo deu errado');
  });
});
