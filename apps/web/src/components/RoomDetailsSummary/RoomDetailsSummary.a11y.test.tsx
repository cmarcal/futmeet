import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { RoomDetailsSummary } from './RoomDetailsSummary';

describe('RoomDetailsSummary accessibility', () => {
  it('has no violations with every field', async () => {
    const { container } = render(
      <RoomDetailsSummary
        playerCount={10}
        details={{
          date: '2026-12-05',
          time: '19:30',
          placeName: 'Quadra do Parque',
          mapUrl: 'https://maps.example.com/q',
          cost: { amountCents: 12000, type: 'total' },
        }}
      />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
