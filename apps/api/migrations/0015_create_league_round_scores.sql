-- One grade per regular player per round, typed by the league owner (ADR 20261207-042). The value is
-- stored in tenths (0 to 100) so there is no float. A player with no row for a round has no grade: it is
-- not zero. Rows go with their round or their player.
CREATE TABLE league_round_scores (
  round_id         TEXT NOT NULL REFERENCES league_rounds (id) ON DELETE CASCADE,
  league_player_id TEXT NOT NULL REFERENCES league_players (id) ON DELETE CASCADE,
  value_tenths     INTEGER NOT NULL CHECK (value_tenths BETWEEN 0 AND 100),
  updated_at       TEXT NOT NULL,
  PRIMARY KEY (round_id, league_player_id)
);

CREATE INDEX idx_league_round_scores_player ON league_round_scores (league_player_id);
