-- Optional position of a league player, the same values as room_players.role.
ALTER TABLE league_players ADD COLUMN role TEXT CHECK (role IS NULL OR role IN ('goalkeeper', 'defender', 'midfielder', 'attacker'));
