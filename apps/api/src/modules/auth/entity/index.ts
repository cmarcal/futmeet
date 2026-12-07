/** Row as D1 returns it. */
export interface SessionRow {
  user_id: string;
  expires_at: string;
  refreshed_at: string;
}

export interface AuthSession {
  userId: string;
  expiresAt: string;
  refreshedAt: string;
}

/** What the Google ID token gives us at login. Never stored: only `sub` reaches D1. */
export interface GoogleProfile {
  sub: string;
  name: string;
}
