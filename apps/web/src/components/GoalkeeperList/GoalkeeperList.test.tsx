import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GoalkeeperList } from './GoalkeeperList';
import css from './GoalkeeperList.module.css?raw';

describe('GoalkeeperList', () => {
  it('renders nothing without goalkeepers', () => {
    const { container } = render(<GoalkeeperList goalkeepers={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lists every goalkeeper under a Goleiros heading with the count and the glove', () => {
    render(
      <GoalkeeperList
        goalkeepers={[
          { id: 'a', name: 'Ana' },
          { id: 'b', name: 'Bia' },
        ]}
      />
    );
    const block = screen.getByRole('region', { name: 'Goleiros' });
    expect(within(block).getByRole('heading', { name: 'Goleiros' })).toBeInTheDocument();
    expect(
      within(block)
        .getAllByRole('listitem')
        .map((li) => li.textContent)
    ).toEqual(['Ana', 'Bia']);
    expect(within(block).getByText('2')).toBeInTheDocument();
    expect(within(block).getByTestId('goalkeeper-glove-icon')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('keeps long names on one line with an ellipsis', () => {
    expect(css).toMatch(/text-overflow:\s*ellipsis/);
    expect(css).toMatch(/white-space:\s*nowrap/);
  });
});
