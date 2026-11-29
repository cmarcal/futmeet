import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayerList } from './PlayerList';
import type { Player } from '../../types';

const createPlayer = (id: string, name: string, priority = false): Player => ({
  id,
  name,
  timestamp: new Date(),
  priority,
});

describe('PlayerList', () => {
  it('should render empty message when no players', () => {
    render(<PlayerList players={[]} />);
    expect(screen.getByText('Nenhum jogador ainda')).toBeInTheDocument();
  });

  it('should render custom empty message', () => {
    render(<PlayerList players={[]} emptyMessage="Custom empty message" />);
    expect(screen.getByText('Custom empty message')).toBeInTheDocument();
  });

  it('should render list of players', () => {
    const players = [createPlayer('1', 'Player 1'), createPlayer('2', 'Player 2')];
    render(<PlayerList players={players} />);
    expect(screen.getByText('Player 1')).toBeInTheDocument();
    expect(screen.getByText('Player 2')).toBeInTheDocument();
  });

  it('should render players in ul element', () => {
    const players = [createPlayer('1', 'Player 1')];
    const { container } = render(<PlayerList players={players} />);
    expect(container.querySelector('ul')).toBeInTheDocument();
    expect(container.querySelectorAll('li')).toHaveLength(1);
  });

  it('should call onTogglePriority when priority is toggled', async () => {
    const players = [createPlayer('1', 'Player 1')];
    const handleTogglePriority = vi.fn();
    render(<PlayerList players={players} onTogglePriority={handleTogglePriority} />);

    const priorityButton = screen.getByLabelText(/prioridade/i);
    const user = userEvent.setup();
    await user.click(priorityButton);
    expect(handleTogglePriority).toHaveBeenCalled();
  });

  it('should call onRemove when player is removed', async () => {
    const players = [createPlayer('1', 'Player 1')];
    const handleRemove = vi.fn();
    render(<PlayerList players={players} onRemove={handleRemove} />);

    const removeButton = screen.getByLabelText(/remover/i);
    const user = userEvent.setup();
    await user.click(removeButton);
    expect(handleRemove).toHaveBeenCalled();
  });

  it('should not show actions when showActions is false', () => {
    const players = [createPlayer('1', 'Player 1')];
    const { container } = render(<PlayerList players={players} showActions={false} />);
    expect(container.querySelector('[aria-label*="prioridade"]')).not.toBeInTheDocument();
  });

  describe('keyboard reorder', () => {
    const players = [createPlayer('1', 'Ana'), createPlayer('2', 'Bia'), createPlayer('3', 'Caio')];
    const getHandles = () => screen.getAllByLabelText('Arrastar para reordenar jogador');

    it('should reorder with ArrowDown and announce the new position', () => {
      const onReorder = vi.fn();
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[0], { key: 'ArrowDown' });
      expect(onReorder).toHaveBeenCalledWith(0, 1);
      expect(screen.getByRole('status')).toHaveTextContent('Ana movido para a posição 2 de 3');
    });

    it('should reorder with ArrowUp', () => {
      const onReorder = vi.fn();
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[2], { key: 'ArrowUp' });
      expect(onReorder).toHaveBeenCalledWith(2, 1);
      expect(screen.getByRole('status')).toHaveTextContent('Caio movido para a posição 2 de 3');
    });

    it('should do nothing at the list edges', () => {
      const onReorder = vi.fn();
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[0], { key: 'ArrowUp' });
      fireEvent.keyDown(getHandles()[2], { key: 'ArrowDown' });
      expect(onReorder).not.toHaveBeenCalled();
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });
  });

  it('should flag only the priority players with the hidden priority label', () => {
    const players = [
      createPlayer('1', 'Ana', true),
      createPlayer('2', 'Bia'),
      createPlayer('3', 'Caio', true),
    ];
    render(<PlayerList players={players} />);
    expect(screen.getAllByText('Prioridade')).toHaveLength(2);
  });
});
