import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoomDetailsSummary, hasRoomDetails } from './RoomDetailsSummary';
import type { RoomDetails } from '../../types';
import css from './RoomDetailsSummary.module.css?raw';

const EMPTY: RoomDetails = { date: null, time: null, placeName: null, mapUrl: null, cost: null };
const FULL: RoomDetails = {
  date: '2026-12-05',
  time: '19:30',
  placeName: 'Quadra do Parque',
  mapUrl: 'https://maps.example.com/q',
  cost: { amountCents: 12000, type: 'total' },
};

const renderSummary = (details: RoomDetails, playerCount = 10) =>
  render(<RoomDetailsSummary details={details} playerCount={playerCount} />);

describe('hasRoomDetails', () => {
  it('is false for all-null details and true when any field is set', () => {
    expect(hasRoomDetails(EMPTY)).toBe(false);
    expect(hasRoomDetails({ ...EMPTY, placeName: 'Quadra' })).toBe(true);
    expect(hasRoomDetails({ ...EMPTY, cost: { amountCents: 0, type: 'total' } })).toBe(true);
  });
});

describe('RoomDetailsSummary', () => {
  it('renders nothing when every field is empty', () => {
    const { container } = renderSummary(EMPTY);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows every field', () => {
    renderSummary(FULL);
    expect(screen.getByRole('region', { name: 'Detalhes da partida' })).toBeInTheDocument();
    expect(screen.getByText('sábado, 5 de dezembro de 2026 às 19:30')).toBeInTheDocument();
    expect(screen.getByText('Quadra do Parque')).toBeInTheDocument();
    expect(
      screen.getByText('R$ 120 no total · R$ 12 por jogador (10 jogadores)')
    ).toBeInTheDocument();
  });

  it('opens the map link in a new tab without leaking the opener', () => {
    renderSummary(FULL);
    const link = screen.getByRole('link', { name: 'Abrir Quadra do Parque no mapa' });
    expect(link).toHaveAttribute('href', 'https://maps.example.com/q');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveTextContent('Ver no mapa');
  });

  it.each([
    ['only the date', { date: '2026-12-05' }, 'sábado, 5 de dezembro de 2026'],
    ['only the time', { time: '19:30' }, '19:30'],
    ['only the place', { placeName: 'Quadra' }, 'Quadra'],
    [
      'only a cost',
      { cost: { amountCents: 1500, type: 'per_player' as const } },
      'R$ 15 por jogador · R$ 150 no total (10 jogadores)',
    ],
  ])('shows %s and hides the rest', (_name, partial, text) => {
    renderSummary({ ...EMPTY, ...partial });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows a map link without a place name', () => {
    renderSummary({ ...EMPTY, mapUrl: 'https://maps.example.com/q' });
    const link = screen.getByRole('link', { name: 'Abrir o local no mapa' });
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows a free-text address as plain text, not as a link', () => {
    renderSummary({ ...EMPTY, mapUrl: 'Rua das Flores, 123' });
    expect(screen.getByText('Rua das Flores, 123')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('never turns a value that is not an https link into a link', () => {
    renderSummary({ ...EMPTY, mapUrl: 'javascript:alert(1)' });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows only the typed cost when there are no players', () => {
    renderSummary({ ...EMPTY, cost: { amountCents: 12000, type: 'total' } }, 0);
    expect(screen.getByText('R$ 120 no total')).toBeInTheDocument();
  });

  it('never mentions payment', () => {
    const { container } = renderSummary(FULL);
    expect(container.textContent).not.toMatch(/pago|pagar|pagamento|pix/i);
  });

  it('styles with tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/var\(--palette-/);
    expect(css).not.toMatch(/--color-priority/);
  });
});
