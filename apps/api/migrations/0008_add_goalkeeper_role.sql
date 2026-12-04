-- Adds 'goalkeeper' to the player roles. SQLite cannot change a CHECK in place, so room_players and
-- game_players are rebuilt: create the new table, copy every row, drop the old one, rename, recreate the
-- indexes. Every column and row is kept.
-- team_players.game_player_id references game_players by name and has no ON DELETE action, so dropping
-- game_players while team_players rows exist fails the foreign key check, even with
-- defer_foreign_keys. The team_players rows are copied aside, deleted, and put back after the rename.
-- The foreign key then points at the rebuilt table.
CREATE TABLE team_players_backup AS SELECT team_id, game_player_id FROM team_players;
DELETE FROM team_players;

CREATE TABLE room_players_new (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  room_id    TEXT    NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(name) <= 50),
  priority   INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1)),
  notes      TEXT    CHECK (notes IS NULL OR length(notes) <= 500),
  position   INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  role       TEXT    CHECK (role IN ('goalkeeper', 'defender', 'midfielder', 'attacker'))
);
INSERT INTO room_players_new (id, room_id, name, priority, notes, position, created_at, role)
  SELECT id, room_id, name, priority, notes, position, created_at, role FROM room_players;
DROP TABLE room_players;
ALTER TABLE room_players_new RENAME TO room_players;
CREATE INDEX idx_room_players_room_id ON room_players (room_id);
CREATE UNIQUE INDEX idx_room_players_position ON room_players (room_id, position);

CREATE TABLE game_players_new (
  id         TEXT    NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  game_id    TEXT    NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  name       TEXT    NOT NULL CHECK (length(name) <= 50),
  priority   INTEGER NOT NULL DEFAULT 0 CHECK (priority IN (0, 1)),
  notes      TEXT    CHECK (notes IS NULL OR length(notes) <= 500),
  position   INTEGER NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  role       TEXT    CHECK (role IN ('goalkeeper', 'defender', 'midfielder', 'attacker'))
);
INSERT INTO game_players_new (id, game_id, name, priority, notes, position, created_at, role)
  SELECT id, game_id, name, priority, notes, position, created_at, role FROM game_players;
DROP TABLE game_players;
ALTER TABLE game_players_new RENAME TO game_players;
CREATE INDEX idx_game_players_game_id ON game_players (game_id);
CREATE UNIQUE INDEX idx_game_players_position ON game_players (game_id, position);

INSERT INTO team_players (team_id, game_player_id)
  SELECT team_id, game_player_id FROM team_players_backup;
DROP TABLE team_players_backup;
