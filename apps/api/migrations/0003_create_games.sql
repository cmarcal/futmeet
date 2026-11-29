-- Port of src/migrations/20260315_03_create_games.ts.
-- SQLite cannot ALTER TABLE ... ADD CONSTRAINT, so the CHECKs live inside CREATE TABLE.
-- games.room_id has no ON DELETE action on purpose (same as Postgres): a room that still has
-- games cannot be deleted.
CREATE TABLE games (
  id          TEXT    NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 21),
  room_id     TEXT    REFERENCES rooms (id),
  team_count  INTEGER NOT NULL DEFAULT 2,
  game_status TEXT    NOT NULL DEFAULT 'setup',
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CONSTRAINT games_team_count_check CHECK (team_count BETWEEN 2 AND 10),
  CONSTRAINT games_game_status_check CHECK (game_status IN ('setup', 'complete'))
);
