import { ApiError } from '../api/client';
import { ERROR_MESSAGES } from './errorMessages';

// The API validates ids as 21 alphanumeric characters and answers 400 otherwise.
export const isNotFoundError = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

export const isRoomStartedError = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 409 && error.code === 'ROOM_ALREADY_STARTED';

export const getApiErrorMessage = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.code === 'D1_QUOTA_EXCEEDED') return ERROR_MESSAGES.D1_QUOTA_EXCEEDED;
    if (error.status === 503 || error.code === 'SERVICE_UNAVAILABLE') {
      return ERROR_MESSAGES.SERVICE_UNAVAILABLE;
    }
    if (error.status === 0) return ERROR_MESSAGES.NETWORK_ERROR;
    if (isRoomStartedError(error)) return ERROR_MESSAGES.ROOM_ALREADY_STARTED;
    if (error.status === 404) return ERROR_MESSAGES.GAME_NOT_FOUND;
    if (error.status === 400) return ERROR_MESSAGES.VALIDATION_ERROR;
  }
  return ERROR_MESSAGES.UNKNOWN_ERROR;
};

export type ApiErrorKind = 'quota' | 'unavailable' | 'network' | 'generic';

export const getApiErrorKind = (error: unknown): ApiErrorKind => {
  if (error instanceof ApiError) {
    if (error.code === 'D1_QUOTA_EXCEEDED') return 'quota';
    if (error.status === 503 || error.code === 'SERVICE_UNAVAILABLE') return 'unavailable';
    if (error.status === 0) return 'network';
  }
  return 'generic';
};

const ERROR_TITLES: Record<ApiErrorKind, string> = {
  quota: 'Limite diário atingido',
  unavailable: 'Serviço indisponível',
  network: 'Sem conexão',
  generic: 'Algo deu errado',
};

export const getApiErrorTitle = (error: unknown): string => ERROR_TITLES[getApiErrorKind(error)];
