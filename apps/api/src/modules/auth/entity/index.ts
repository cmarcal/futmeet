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
