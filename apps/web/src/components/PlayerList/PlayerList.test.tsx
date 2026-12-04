import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { PlayerList } from './PlayerList';
import css from './PlayerList.module.css?raw';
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

  it('should expose the list with an accessible name', () => {
    const players = [createPlayer('1', 'Player 1')];
    render(<PlayerList players={players} />);
    expect(screen.getByRole('list', { name: 'Jogadores' })).toBeInTheDocument();
  });

  it('should name the list and number the rows from startIndex', () => {
    const players = [createPlayer('13', 'Player 13'), createPlayer('14', 'Player 14')];
    render(<PlayerList players={players} listLabel="Lista de espera" startIndex={12} />);
    const list = screen.getByRole('list', { name: 'Lista de espera' });
    expect(within(list).getByText('13')).toBeInTheDocument();
    expect(within(list).getByText('14')).toBeInTheDocument();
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

    it('should reorder with ArrowDown and announce the new position', async () => {
      const onReorder = vi.fn().mockResolvedValue(true);
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[0], { key: 'ArrowDown' });
      expect(onReorder).toHaveBeenCalledWith(0, 1);
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('Ana movido para a posição 2 de 3')
      );
    });

    it('should reorder with ArrowUp', async () => {
      const onReorder = vi.fn().mockResolvedValue(true);
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[2], { key: 'ArrowUp' });
      expect(onReorder).toHaveBeenCalledWith(2, 1);
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('Caio movido para a posição 2 de 3')
      );
    });

    it('should not announce the move before the reorder settles', async () => {
      let settle: (ok: boolean) => void = () => undefined;
      const onReorder = vi.fn().mockReturnValue(
        new Promise<boolean>((resolve) => {
          settle = resolve;
        })
      );
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[0], { key: 'ArrowDown' });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      await act(async () => settle(true));
      expect(screen.getByRole('status')).toHaveTextContent('Ana movido para a posição 2 de 3');
    });

    it('should announce the failure in Portuguese when the reorder fails', async () => {
      const onReorder = vi.fn().mockResolvedValue(false);
      render(<PlayerList players={players} onReorder={onReorder} />);
      fireEvent.keyDown(getHandles()[1], { key: 'ArrowDown' });
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'Não foi possível mover Bia. A ordem foi restaurada.'
        )
      );
      expect(screen.getByRole('status')).not.toHaveTextContent('movido');
    });

    it('should keep focus on the handle after consecutive moves', async () => {
      const Harness = () => {
        const [list, setList] = useState(players);
        const onReorder = async (from: number, to: number) => {
          setList((prev) => {
            const next = [...prev];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved);
            return next;
          });
          return true;
        };
        return <PlayerList players={list} onReorder={onReorder} />;
      };
      render(<Harness />);
      const handle = getHandles()[0];
      handle.focus();
      for (let i = 0; i < 2; i++) {
        await act(async () => {
          fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' });
        });
        expect(document.activeElement).toBe(handle);
      }
      await act(async () => {
        fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowUp' });
      });
      expect(document.activeElement).toBe(handle);
      expect(getHandles()[1]).toBe(handle);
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

  it('lets the empty state fill the free space so it sits centered in the page', () => {
    render(<PlayerList players={[]} />);
    expect(screen.getByText('Nenhum jogador ainda')).toBeInTheDocument();
    expect(css).toMatch(/[.]empty [{][^]*flex: 1[^]*justify-content: center/);
  });
});

describe('PlayerList position picker', () => {
  const players = [createPlayer('1', 'Ana'), createPlayer('2', 'Bia')];

  it('should not offer a position button without onSetRole', () => {
    render(<PlayerList players={players} />);
    expect(screen.queryByRole('button', { name: /posição/i })).not.toBeInTheDocument();
  });

  it('should open one picker at a time', async () => {
    const user = userEvent.setup();
    render(<PlayerList players={players} onSetRole={() => {}} />);
    const ana = screen.getByRole('button', { name: 'Definir posição de Ana' });
    const bia = screen.getByRole('button', { name: 'Definir posição de Bia' });
    await user.click(ana);
    expect(ana).toHaveAttribute('aria-expanded', 'true');
    expect(bia).toHaveAttribute('aria-expanded', 'false');
    await user.click(bia);
    expect(ana).toHaveAttribute('aria-expanded', 'false');
    expect(bia).toHaveAttribute('aria-expanded', 'true');
    await user.click(bia);
    expect(bia).toHaveAttribute('aria-expanded', 'false');
  });

  it('should pass the chosen role to onSetRole and close the picker', async () => {
    const user = userEvent.setup();
    const onSetRole = vi.fn();
    render(<PlayerList players={players} onSetRole={onSetRole} />);
    await user.click(screen.getByRole('button', { name: 'Definir posição de Bia' }));
    const picker = document.getElementById('role-picker-2') as HTMLElement;
    await user.click(within(picker).getByRole('radio', { name: 'Defesa' }));
    expect(onSetRole).toHaveBeenCalledWith('2', 'defender');
    expect(screen.getByRole('button', { name: 'Definir posição de Bia' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });
});
