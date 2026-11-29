-- Port of src/migrations/20260315_02_create_room_players.ts.
-- uuid -> TEXT (ids come from crypto.randomUUID() in application code), boolean -> INTEGER 0/1,
-- varchar(n) -> TEXT with a length CHECK (SQLite ignores the n of VARCHAR(n)).
CREATE TABLE room_players (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  room_id    TEXT    NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(name) <= 50),
  priority   INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1)),
  notes      TEXT    CHECK (notes IS NULL OR length(notes) <= 500),
  position   INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_room_players_room_id ON room_players (room_id);
CREATE UNIQUE INDEX idx_room_players_position ON room_players (room_id, position);
