import { AppError } from '@core/error/index.js';

/** The flag is off or the Google client is not configured: the routes behave as if they do not exist. */
export class AuthNotAvailable extends AppError {
  constructor() {
    super('NOT_FOUND', 'Not found', 404);
  }
}

export class InvalidLoginState extends AppError {
  constructor() {
    super('INVALID_LOGIN_STATE', 'The sign-in attempt is invalid or expired. Try again.', 400);
  }
}

export class GoogleLoginFailed extends AppError {
  constructor() {
    super('GOOGLE_LOGIN_FAILED', 'Google sign-in failed. Try again.', 502);
  }
}
