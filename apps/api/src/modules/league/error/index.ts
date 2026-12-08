import { AppError } from '@core/error/index.js';

/** The flag is off: the routes behave as if they do not exist. */
export class LeagueNotAvailable extends AppError {
  constructor() {
    super('NOT_FOUND', 'Not found', 404);
  }
}

/** Every league route needs a signed-in user (the fm_auth cookie from ADR 20261207-041). */
export class LeagueSignInRequired extends AppError {
  constructor() {
    super('UNAUTHORIZED', 'Sign in to use leagues', 401);
  }
}

/** No such league, or it belongs to someone else: the same answer, so its existence is not revealed. */
export class LeagueNotFound extends AppError {
  constructor(leagueId: string) {
    super('LEAGUE_NOT_FOUND', `League '${leagueId}' not found`, 404);
  }
}

export class LeaguePlayerNameTaken extends AppError {
  constructor() {
    super(
      'LEAGUE_PLAYER_NAME_TAKEN',
      'Player names must be unique in a league, ignoring case',
      409
    );
  }
}

export class LeaguePlayerNotFound extends AppError {
  constructor(playerId: string) {
    super('LEAGUE_PLAYER_NOT_FOUND', `Player '${playerId}' not found in league`, 404);
  }
}

/** The league already holds the most players it can (MAX_LEAGUE_ROSTER). */
export class LeagueFull extends AppError {
  constructor() {
    super('LEAGUE_FULL', 'A league holds at most 60 players', 409);
  }
}

export class LeaguePlayerPositionInvalid extends AppError {
  constructor() {
    super('INVALID_LEAGUE_PLAYER_POSITION', 'position must be an existing player position', 400);
  }
}
