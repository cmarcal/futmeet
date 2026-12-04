-- Optional player limit on the room (FM-212), shown in the web app as "vagas".
-- NULL means no limit. Players past the limit wait in arrival order; nothing about the waitlist
-- is stored, it is derived from room_players.position.
ALTER TABLE rooms ADD COLUMN max_players INTEGER CHECK (max_players IS NULL OR max_players BETWEEN 2 AND 100);
