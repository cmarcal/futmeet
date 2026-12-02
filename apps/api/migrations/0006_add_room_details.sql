-- Optional match details on the room (FM-198). Games read them through a LEFT JOIN on
-- games.room_id and have no copy, see ADR 20261202-035.
-- play_date and play_time are the local values the host typed, with no time zone.
-- cost_per_player_cents is the price per player in BRL cents.
ALTER TABLE rooms ADD COLUMN play_date  TEXT CHECK (play_date IS NULL OR play_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]');
ALTER TABLE rooms ADD COLUMN play_time  TEXT CHECK (play_time IS NULL OR play_time GLOB '[0-2][0-9]:[0-5][0-9]');
ALTER TABLE rooms ADD COLUMN place_name TEXT CHECK (place_name IS NULL OR length(place_name) BETWEEN 1 AND 100);
ALTER TABLE rooms ADD COLUMN map_url    TEXT CHECK (map_url IS NULL OR length(map_url) BETWEEN 1 AND 500);
ALTER TABLE rooms ADD COLUMN cost_per_player_cents INTEGER CHECK (cost_per_player_cents IS NULL OR cost_per_player_cents >= 0);
