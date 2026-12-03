-- Optional position of a player (FM-205). The column is named role because position already means
-- list order. NULL means no role. Existing rows keep NULL, there is no backfill.
ALTER TABLE room_players ADD COLUMN role TEXT CHECK (role IN ('defender', 'midfielder', 'attacker'));
ALTER TABLE game_players ADD COLUMN role TEXT CHECK (role IN ('defender', 'midfielder', 'attacker'));
