-- Optional sign-in with a third-party identity provider (ADR 20261207-041). A user is only the provider
-- name and the provider's stable subject (the OpenID Connect `sub`): no name, email, avatar or provider
-- token is stored. A session row holds the SHA-256 of the random token kept in the fm_auth
-- cookie, so a database leak does not hand out usable sessions.
CREATE TABLE users (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  provider   TEXT NOT NULL CHECK (length(provider) BETWEEN 1 AND 32),
  subject    TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 255),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (provider, subject)
);

CREATE TABLE sessions (
  id           TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 64),
  user_id      TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at   TEXT NOT NULL,
  refreshed_at TEXT NOT NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_sessions_user_id ON sessions (user_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);
