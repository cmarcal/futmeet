-- A random token the owner can switch on to share the league's stats read-only (ADR 20261210-046).
-- NULL means sharing is off. SQLite cannot add a UNIQUE column, so uniqueness is a partial index.
ALTER TABLE leagues ADD COLUMN share_token TEXT;
CREATE UNIQUE INDEX idx_leagues_share_token ON leagues (share_token) WHERE share_token IS NOT NULL;
