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

/** A round needs at least one player: the league has no regular players and none were chosen. */
export class LeagueEmptyRound extends AppError {
  constructor() {
    super('LEAGUE_EMPTY_ROUND', 'The round has no players', 400);
  }
}

/** The ids sent for a round must be rotating players of that same league. */
export class LeaguePlayerNotRotating extends AppError {
  constructor() {
    super(
      'LEAGUE_PLAYER_NOT_ROTATING',
      'Every chosen player must be a rotating player of this league',
      400
    );
  }
}

/** Two rounds were opened at the same moment and took the same number. The caller can retry. */
export class LeagueRoundConflict extends AppError {
  constructor() {
    super('LEAGUE_ROUND_CONFLICT', 'Another round was created at the same time, try again', 409);
  }
}

/** No such round in this league. The league itself exists and is the caller's. */
export class LeagueRoundNotFound extends AppError {
  constructor(roundId: string) {
    super('LEAGUE_ROUND_NOT_FOUND', `Round '${roundId}' not found in league`, 404);
  }
}

/** Only a regular player that is in the round can be graded. */
export class LeagueScorePlayerNotEligible extends AppError {
  constructor() {
    super(
      'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE',
      'Every graded player must be a regular player of this round',
      400
    );
  }
}

/** Only the newest round of a league takes grades: a newer round closed this one. */
export class LeagueRoundLocked extends AppError {
  constructor(roundId: string) {
    super('ROUND_LOCKED', `Round '${roundId}' is closed: a newer round exists`, 409);
  }
}

/** An unknown or revoked share token. The same answer for both, so a revoked link reveals nothing. */
export class SharedLeagueNotFound extends AppError {
  constructor() {
    super('NOT_FOUND', 'Not found', 404);
  }
}
