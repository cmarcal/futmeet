-- A rating is a neutral optional number about a player, in tenths of a point (0 to 100).
-- It is never returned by the API; the game draw reads it to balance the teams.
ALTER TABLE room_players ADD COLUMN rating_tenths INTEGER
  CHECK (rating_tenths IS NULL OR rating_tenths BETWEEN 0 AND 100);
ALTER TABLE game_players ADD COLUMN rating_tenths INTEGER
  CHECK (rating_tenths IS NULL OR rating_tenths BETWEEN 0 AND 100);
