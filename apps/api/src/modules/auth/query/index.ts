import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';

/** Statement builders for users and sessions. Timestamps are ISO 8601 UTC text, so they compare as strings. */
export class AuthQuery {
  constructor(private readonly db: Db) {}

  insertUserIfMissing(id: string, provider: string, subject: string): D1PreparedStatement {
    return this.db
      .prepare('INSERT OR IGNORE INTO users (id, provider, subject) VALUES (?, ?, ?)')
      .bind(id, provider, subject);
  }

  insertSessionForSubject(
    tokenHash: string,
    provider: string,
    subject: string,
    expiresAt: string,
    now: string
  ): D1PreparedStatement {
    return this.db
      .prepare(
        'INSERT INTO sessions (id, user_id, expires_at, refreshed_at) SELECT ?, id, ?, ? FROM users WHERE provider = ? AND subject = ?'
      )
      .bind(tokenHash, expiresAt, now, provider, subject);
  }

  deleteExpiredSessions(now: string): D1PreparedStatement {
    return this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(now);
  }

  selectSession(tokenHash: string): D1PreparedStatement {
    return this.db
      .prepare('SELECT user_id, expires_at, refreshed_at FROM sessions WHERE id = ?')
      .bind(tokenHash);
  }

  refreshSession(tokenHash: string, expiresAt: string, now: string): D1PreparedStatement {
    return this.db
      .prepare('UPDATE sessions SET expires_at = ?, refreshed_at = ? WHERE id = ?')
      .bind(expiresAt, now, tokenHash);
  }

  deleteSession(tokenHash: string): D1PreparedStatement {
    return this.db.prepare('DELETE FROM sessions WHERE id = ?').bind(tokenHash);
  }
}
