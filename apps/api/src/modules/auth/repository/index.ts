import type { Db } from '@core/framework/d1/index.js';
import type { AuthSession, SessionRow } from '@modules/auth/entity/index.js';
import { AuthQuery } from '@modules/auth/query/index.js';

export interface NewSession {
  provider: string;
  subject: string;
  /** Used only when this person has no user yet. */
  userId: string;
  tokenHash: string;
  expiresAt: string;
  now: string;
}

export class AuthRepository {
  private readonly q: AuthQuery;

  constructor(private readonly db: Db) {
    this.q = new AuthQuery(db);
  }

  /** One batch: find-or-create the user, open the session and drop expired sessions (lazy cleanup). */
  async createSession(session: NewSession): Promise<void> {
    await this.db.batch([
      this.q.insertUserIfMissing(session.userId, session.provider, session.subject),
      this.q.insertSessionForSubject(
        session.tokenHash,
        session.provider,
        session.subject,
        session.expiresAt,
        session.now
      ),
      this.q.deleteExpiredSessions(session.now),
    ]);
  }

  async findSession(tokenHash: string): Promise<AuthSession | null> {
    const row = await this.q.selectSession(tokenHash).first<SessionRow>();
    if (!row) return null;
    return { userId: row.user_id, expiresAt: row.expires_at, refreshedAt: row.refreshed_at };
  }

  async refreshSession(tokenHash: string, expiresAt: string, now: string): Promise<void> {
    await this.q.refreshSession(tokenHash, expiresAt, now).run();
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.q.deleteSession(tokenHash).run();
  }
}
