-- Port of src/migrations/20260315_04_create_game_players.ts.
CREATE TABLE game_players (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  game_id    TEXT    NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(name) <= 50),
  priority   INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1)),
  notes      TEXT    CHECK (notes IS NULL OR length(notes) <= 500),
  position   INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_game_players_game_id ON game_players (game_id);
CREATE UNIQUE INDEX idx_game_players_position ON game_players (game_id, position);
