-- A league is an owned group with a roster that opens ordinary rooms, one per round (ADR 20261207-042).
-- It lives beside the rooms: nothing here changes the rooms table. Roster players have uuid ids so later
-- statistics attach to the player and never to a name. Names are unique inside a league ignoring case.
CREATE TABLE leagues (
  id            TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 21),
  owner_user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  -- Optional match details, the same rules as on rooms (migrations 0006 and 0009). There is no date: it
  -- belongs to the room of each round.
  place_name    TEXT CHECK (place_name IS NULL OR length(place_name) BETWEEN 1 AND 100),
  map_url       TEXT CHECK (map_url IS NULL OR length(map_url) BETWEEN 1 AND 500),
  play_time     TEXT CHECK (play_time IS NULL OR play_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  cost_per_player_cents INTEGER CHECK (cost_per_player_cents IS NULL OR cost_per_player_cents >= 0),
  max_players   INTEGER CHECK (max_players IS NULL OR max_players BETWEEN 2 AND 100),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_leagues_owner_user_id ON leagues (owner_user_id);

CREATE TABLE league_players (
  id         TEXT NOT NULL PRIMARY KEY CHECK (length(id) = 36),
  league_id  TEXT NOT NULL REFERENCES leagues (id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
  kind       TEXT NOT NULL DEFAULT 'regular' CHECK (kind IN ('regular', 'rotating')),
  position   INTEGER NOT NULL CHECK (position >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (league_id, name COLLATE NOCASE)
);

CREATE UNIQUE INDEX idx_league_players_position ON league_players (league_id, position);

CREATE TABLE league_rounds (
  id           TEXT NOT NULL PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 21),
  league_id    TEXT NOT NULL REFERENCES leagues (id) ON DELETE CASCADE,
  room_id      TEXT NOT NULL REFERENCES rooms (id),
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX idx_league_rounds_number ON league_rounds (league_id, round_number);
CREATE UNIQUE INDEX idx_league_rounds_room_id ON league_rounds (room_id);

CREATE TABLE league_round_players (
  round_id         TEXT NOT NULL REFERENCES league_rounds (id) ON DELETE CASCADE,
  league_player_id TEXT NOT NULL REFERENCES league_players (id) ON DELETE CASCADE,
  room_player_id   TEXT REFERENCES room_players (id) ON DELETE SET NULL,
  PRIMARY KEY (round_id, league_player_id)
);

CREATE INDEX idx_league_round_players_player ON league_round_players (league_player_id);
