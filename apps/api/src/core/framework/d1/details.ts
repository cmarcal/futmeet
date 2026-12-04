import type { RoomDetails } from '@futmeet/shared/types';

/** Detail columns of a `rooms` row. Absent on rows that were not selected with them (INSERT RETURNING). */
export interface DetailsColumns {
  play_date?: string | null;
  play_time?: string | null;
  place_name?: string | null;
  map_url?: string | null;
  cost_per_player_cents?: number | null;
  max_players?: number | null;
}

/** Column list for selects. `prefix` is the table alias when the rooms table is joined, for example `r.`. */
export const detailsColumns = (prefix = ''): string =>
  ['play_date', 'play_time', 'place_name', 'map_url', 'cost_per_player_cents', 'max_players']
    .map((column) => `${prefix}${column}`)
    .join(', ');

/** Row columns to the API shape. A LEFT JOIN without a room gives all null. */
export const rowToDetails = (row: DetailsColumns): RoomDetails => ({
  date: row.play_date ?? null,
  time: row.play_time ?? null,
  placeName: row.place_name ?? null,
  mapUrl: row.map_url ?? null,
  costPerPlayerCents: row.cost_per_player_cents ?? null,
  maxPlayers: row.max_players ?? null,
});
