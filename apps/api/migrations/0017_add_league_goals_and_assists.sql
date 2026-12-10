-- Goals and assists per player per round, typed by the league owner (ADR 20261210-045). NULL means "not
-- recorded", which is not zero: rounds graded before this migration stay NULL and are left out of per-game
-- averages. The row exists only with a grade, so these follow the grade's lifecycle.
ALTER TABLE league_round_scores ADD COLUMN goals INTEGER CHECK (goals IS NULL OR goals >= 0);
ALTER TABLE league_round_scores ADD COLUMN assists INTEGER CHECK (assists IS NULL OR assists >= 0);
