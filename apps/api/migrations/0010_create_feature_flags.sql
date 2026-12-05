-- Feature flags (FM-232). One row per flag; a flag with no row is off.
-- Rows are written only by `npm run flag:set`, never by an API route.
CREATE TABLE feature_flags (
  name    TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1))
);
