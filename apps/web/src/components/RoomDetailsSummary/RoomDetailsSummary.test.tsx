import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RoomDetailsSummary, hasRoomDetails } from './RoomDetailsSummary';
import type { RoomDetails } from '../../types';
import css from './RoomDetailsSummary.module.css?raw';

const EMPTY: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const FULL: RoomDetails = {
  date: '2026-12-05',
  time: '19:30',
  placeName: 'Quadra do Parque',
  mapUrl: 'https://maps.example.com/q',
  costPerPlayerCents: 1200,
  maxPlayers: 12,
};

const renderSummary = (details: RoomDetails) => render(<RoomDetailsSummary details={details} />);

describe('RoomDetailsSummary inline', () => {
  it('lays the items out in a row only when asked', () => {
    const { container, rerender } = render(<RoomDetailsSummary details={FULL} />);
    expect(container.querySelector('ul')).toHaveAttribute('data-inline', 'false');
    rerender(<RoomDetailsSummary details={FULL} inline />);
    expect(container.querySelector('ul')).toHaveAttribute('data-inline', 'true');
    expect(container.querySelectorAll('svg')).toHaveLength(4);
    expect(container).toHaveTextContent('R$ 12');
    expect(container).not.toHaveTextContent('por jogador');
    expect(css).toMatch(/\[data-inline='true'\][\s\S]*flex-wrap: wrap/);
    expect(css).toMatch(/\[data-inline='true'\][\s\S]*--color-home-accent/);
  });
});

describe('hasRoomDetails', () => {
  it('is false for all-null details and true when any field is set', () => {
    expect(hasRoomDetails(EMPTY)).toBe(false);
    expect(hasRoomDetails({ ...EMPTY, placeName: 'Quadra' })).toBe(true);
    expect(hasRoomDetails({ ...EMPTY, costPerPlayerCents: 0 })).toBe(true);
    expect(hasRoomDetails({ ...EMPTY, maxPlayers: 12 })).toBe(true);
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
    expect(screen.getByText('R$ 12 por jogador')).toBeInTheDocument();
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
    ['only vagas', { maxPlayers: 12 }, '12 vagas'],
    ['only a price', { costPerPlayerCents: 1500, maxPlayers: null }, 'R$ 15 por jogador'],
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

  it('shows cents and a zero price', () => {
    renderSummary({ ...EMPTY, costPerPlayerCents: 1250, maxPlayers: null });
    expect(screen.getByText('R$ 12,50 por jogador')).toBeInTheDocument();
    renderSummary({ ...EMPTY, costPerPlayerCents: 0, maxPlayers: null });
    expect(screen.getByText('R$ 0 por jogador')).toBeInTheDocument();
  });

  it('shows nothing for vagas when it is null', () => {
    renderSummary({ ...EMPTY, placeName: 'Quadra' });
    expect(screen.queryByText(/vagas/)).not.toBeInTheDocument();
  });

  it('shows no total and no player count', () => {
    const { container } = renderSummary(FULL);
    expect(container.textContent).not.toMatch(/total|\d+ jogadores/i);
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

describe('RoomDetailsSummary embedded and hideMaxPlayers', () => {
  it('hides the vagas line when asked and keeps the other lines', () => {
    render(<RoomDetailsSummary details={FULL} hideMaxPlayers />);
    expect(screen.queryByText('12 vagas')).not.toBeInTheDocument();
    expect(screen.getByText('Quadra do Parque')).toBeInTheDocument();
  });

  it('shows the vagas line by default', () => {
    renderSummary(FULL);
    expect(screen.getByText('12 vagas')).toBeInTheDocument();
  });

  it('renders nothing when only the hidden vagas line would remain', () => {
    const { container } = render(
      <RoomDetailsSummary details={{ ...EMPTY, maxPlayers: 8 }} hideMaxPlayers />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('marks the summary as embedded and resets its card chrome', () => {
    render(<RoomDetailsSummary details={FULL} embedded />);
    expect(screen.getByRole('region', { name: 'Detalhes da partida' })).toHaveAttribute(
      'data-embedded',
      'true'
    );
    expect(css).toMatch(/data-embedded='true'[^}]*background: none/);
    expect(css).toMatch(/data-embedded='true'[^}]*border: 0/);
  });
});
