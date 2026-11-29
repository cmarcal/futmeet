-- Port of src/migrations/20260315_01_create_rooms.ts (Knex, PostgreSQL).
-- Timestamps are TEXT, ISO 8601 UTC with milliseconds ("2026-03-15T12:00:00.000Z"), the same
-- string Date#toISOString() produces. See ADR 20261129-020.
CREATE TABLE rooms (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 21),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
