import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerCard } from './PlayerCard';
import type { Player } from '../../types';

const mockPlayer: Player = {
  id: 'player-1',
  name: 'Alice Silva',
  priority: false,
  timestamp: new Date('2024-01-01'),
};

const mockPriorityPlayer: Player = {
  id: 'player-2',
  name: 'Bob Santos',
  priority: true,
  timestamp: new Date('2024-01-01'),
};

describe('PlayerCard accessibility', () => {
  it('should have no violations with default player', async () => {
    const { container } = render(
      <PlayerCard
        player={mockPlayer}
        index={0}
        onTogglePriority={() => {}}
        onRemove={() => {}}
        showActions={true}
      />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have no violations with priority player', async () => {
    const { container } = render(
      <PlayerCard
        player={mockPriorityPlayer}
        index={1}
        onTogglePriority={() => {}}
        onRemove={() => {}}
        showActions={true}
      />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have no violations without actions', async () => {
    const { container } = render(<PlayerCard player={mockPlayer} index={0} showActions={false} />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have no violations with the move area', async () => {
    const { container } = render(
      <PlayerCard
        player={mockPlayer}
        index={0}
        onTogglePriority={() => {}}
        onRemove={() => {}}
        showActions={true}
        onOpenMove={() => {}}
        total={9}
      />
    );
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });

  it('should have no violations for a priority player with notes and a long name', async () => {
    const { container, getByText } = render(
      <PlayerCard
        player={{
          ...mockPriorityPlayer,
          name: 'Alexandre Nascimento de Albuquerque Cavalcanti Filho',
          notes: 'Goleiro',
        }}
        index={4}
        onTogglePriority={() => {}}
        onRemove={() => {}}
        onOpenMove={() => {}}
        total={9}
      />
    );
    expect(getByText('Prioridade')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should keep every control reachable by keyboard', () => {
    const { getAllByRole } = render(
      <PlayerCard
        player={mockPriorityPlayer}
        index={0}
        onTogglePriority={() => {}}
        onRemove={() => {}}
      />
    );
    getAllByRole('button').forEach((button) => {
      expect(button).not.toHaveAttribute('tabindex', '-1');
      expect(button).toHaveAccessibleName();
    });
  });

  it('should have no violations with the position button, set and empty', async () => {
    const { container } = render(
      <ul>
        <li>
          <PlayerCard
            player={{ ...mockPlayer, role: 'defender' }}
            index={0}
            onSetRole={() => {}}
            onTogglePriority={() => {}}
            onRemove={() => {}}
          />
        </li>
        <li>
          <PlayerCard
            player={mockPriorityPlayer}
            index={1}
            onSetRole={() => {}}
            onTogglePriority={() => {}}
            onRemove={() => {}}
          />
        </li>
      </ul>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
