import { describe, expect, it } from 'vitest';
import { detailsColumns, rowToDetails } from '../details.js';

describe('detailsColumns', () => {
  it('lists the detail columns, with an optional table prefix', () => {
    expect(detailsColumns()).toBe(
      'play_date, play_time, place_name, map_url, cost_per_player_cents'
    );
    expect(detailsColumns('r.')).toBe(
      'r.play_date, r.play_time, r.place_name, r.map_url, r.cost_per_player_cents'
    );
  });
});

describe('rowToDetails', () => {
  it('maps a full row', () => {
    expect(
      rowToDetails({
        play_date: '2026-12-05',
        play_time: '19:30',
        place_name: 'Quadra',
        map_url: 'https://maps.example.com',
        cost_per_player_cents: 1200,
      })
    ).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      costPerPlayerCents: 1200,
    });
  });

  it('keeps a zero price', () => {
    expect(rowToDetails({ cost_per_player_cents: 0 }).costPerPlayerCents).toBe(0);
  });

  it('gives all null for null columns and for columns that are absent', () => {
    const empty = {
      date: null,
      time: null,
      placeName: null,
      mapUrl: null,
      costPerPlayerCents: null,
    };
    expect(rowToDetails({})).toEqual(empty);
    expect(
      rowToDetails({
        play_date: null,
        play_time: null,
        place_name: null,
        map_url: null,
        cost_per_player_cents: null,
      })
    ).toEqual(empty);
  });
});
