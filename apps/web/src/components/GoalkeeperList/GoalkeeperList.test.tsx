import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GoalkeeperList } from './GoalkeeperList';
import type { Player } from '../../types';

const keeper = (name: string): Player => ({
  id: name,
  name,
  priority: false,
  timestamp: new Date(0),
  role: 'goalkeeper',
});

describe('GoalkeeperList', () => {
  it('renders nothing without goalkeepers', () => {
    const { container } = render(<GoalkeeperList goalkeepers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists every goalkeeper under a Goleiros heading, tagged GOL', () => {
    render(<GoalkeeperList goalkeepers={[keeper('Ana'), keeper('Bia')]} />);
    const card = screen.getByRole('article');
    expect(within(card).getByRole('heading', { name: 'Goleiros' })).toBeInTheDocument();
    expect(within(card).getByText('Ana')).toBeInTheDocument();
    expect(within(card).getByText('Bia')).toBeInTheDocument();
    expect(within(card).getAllByRole('img', { name: 'Goleiro' })).toHaveLength(2);
  });

  it('has no position mix, since goalkeepers are not part of a team', () => {
    render(<GoalkeeperList goalkeepers={[keeper('Ana')]} />);
    expect(screen.queryByRole('list', { name: 'Posições do time' })).not.toBeInTheDocument();
  });
});
