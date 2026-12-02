import { describe, expect, it } from 'vitest';
import { detailsColumns, rowToDetails } from '../details.js';

describe('detailsColumns', () => {
  it('lists the six columns, with an optional table prefix', () => {
    expect(detailsColumns()).toBe(
      'play_date, play_time, place_name, map_url, cost_cents, cost_type'
    );
    expect(detailsColumns('r.')).toBe(
      'r.play_date, r.play_time, r.place_name, r.map_url, r.cost_cents, r.cost_type'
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
        cost_cents: 12000,
        cost_type: 'total',
      })
    ).toEqual({
      date: '2026-12-05',
      time: '19:30',
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com',
      cost: { amountCents: 12000, type: 'total' },
    });
  });

  it('keeps a zero cost', () => {
    expect(rowToDetails({ cost_cents: 0, cost_type: 'per_player' }).cost).toEqual({
      amountCents: 0,
      type: 'per_player',
    });
  });

  it('gives all null for null columns and for columns that are absent', () => {
    const empty = { date: null, time: null, placeName: null, mapUrl: null, cost: null };
    expect(rowToDetails({})).toEqual(empty);
    expect(
      rowToDetails({
        play_date: null,
        play_time: null,
        place_name: null,
        map_url: null,
        cost_cents: null,
        cost_type: null,
      })
    ).toEqual(empty);
  });

  it('gives no cost when only one of its columns is set', () => {
    expect(rowToDetails({ cost_cents: 100, cost_type: null }).cost).toBeNull();
    expect(rowToDetails({ cost_cents: null, cost_type: 'total' }).cost).toBeNull();
  });
});
