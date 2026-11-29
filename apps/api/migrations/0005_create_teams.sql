-- Port of src/migrations/20260315_05_create_teams.ts (teams and team_players).
-- team_players.game_player_id has no ON DELETE action (same as Postgres). Deleting a game still
-- works: the cascade through teams removes the team_players rows in the same statement.
CREATE TABLE teams (
  id       TEXT    NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  game_id  TEXT    NOT NULL REFERENCES games (id) ON DELETE CASCADE,
  name     TEXT    NOT NULL CHECK (length(name) <= 50),
  position INTEGER NOT NULL
);

CREATE INDEX idx_teams_game_id ON teams (game_id);

CREATE TABLE team_players (
  team_id        TEXT NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  game_player_id TEXT NOT NULL REFERENCES game_players (id),
  PRIMARY KEY (team_id, game_player_id)
);
