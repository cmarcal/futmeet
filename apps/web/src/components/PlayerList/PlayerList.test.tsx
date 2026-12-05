import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { PlayerList, REORDER_HINT } from './PlayerList';
import { ToastProvider } from '../Toast';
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
    const getHandles = () => screen.getAllByRole('button', { name: /^Mover / });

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

    it('should keep focus on the card after consecutive moves', async () => {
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

describe('PlayerList move sheet', () => {
  const players = [
    createPlayer('1', 'Ana'),
    createPlayer('2', 'Bia'),
    createPlayer('3', 'Caio'),
    createPlayer('4', 'Davi'),
  ];

  const Harness = ({
    onReorder,
    capacity = null,
  }: {
    onReorder: (from: number, to: number) => Promise<boolean>;
    capacity?: number | null;
  }) => {
    const [list, setList] = useState(players);
    const handleReorder = async (from: number, to: number) => {
      setList((prev) => {
        const next = [...prev];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        return next;
      });
      return onReorder(from, to);
    };
    return <PlayerList players={list} onReorder={handleReorder} capacity={capacity} />;
  };

  const ToastProbe = ({ children }: { children: React.ReactNode }) => (
    <ToastProvider>{children}</ToastProvider>
  );

  it('should open the sheet when a card is tapped and show the current position', async () => {
    const user = userEvent.setup();
    render(<PlayerList players={players} onReorder={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Mover Caio, posição 3 de 4' }));
    const dialog = screen.getByRole('dialog', { name: 'Mover Caio' });
    expect(dialog).toHaveAccessibleDescription('Posição atual: 3 de 4');
  });

  it('should not open the sheet from the star or the remove button', async () => {
    const user = userEvent.setup();
    render(
      <PlayerList
        players={players}
        onReorder={vi.fn()}
        onTogglePriority={() => {}}
        onRemove={() => {}}
      />
    );
    await user.click(screen.getAllByLabelText('Marcar como prioridade')[0]);
    await user.click(screen.getByLabelText('Remover Ana'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should not offer the sheet without onReorder or when actions are hidden', () => {
    const { rerender } = render(<PlayerList players={players} />);
    expect(screen.queryByRole('button', { name: /^Mover / })).not.toBeInTheDocument();
    rerender(<PlayerList players={players} onReorder={vi.fn()} showActions={false} />);
    expect(screen.queryByRole('button', { name: /^Mover / })).not.toBeInTheDocument();
  });

  it('should move the last player to the first position and announce it', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(true);
    render(<Harness onReorder={onReorder} />);
    await user.click(screen.getByRole('button', { name: 'Mover Davi, posição 4 de 4' }));
    await user.click(screen.getByRole('button', { name: 'Mover para a posição 1' }));
    expect(onReorder).toHaveBeenCalledWith(3, 0);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Davi movido para a posição 1 de 4')
    );
    expect(screen.getAllByRole('button', { name: /^Mover / })[0]).toHaveAccessibleName(
      'Mover Davi, posição 1 de 4'
    );
  });

  it('should use the quick moves', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(true);
    render(<PlayerList players={players} onReorder={onReorder} />);
    await user.click(screen.getByRole('button', { name: 'Mover Bia, posição 2 de 4' }));
    await user.click(screen.getByRole('button', { name: 'Descer 1' }));
    expect(onReorder).toHaveBeenCalledWith(1, 2);
  });

  it('should return the focus to the card when the sheet closes with Escape', async () => {
    const user = userEvent.setup();
    render(<PlayerList players={players} onReorder={vi.fn()} />);
    const card = screen.getByRole('button', { name: 'Mover Bia, posição 2 de 4' });
    await user.click(card);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(card).toHaveFocus();
  });

  it('should open from the keyboard with Enter and Space', async () => {
    const user = userEvent.setup();
    render(<PlayerList players={players} onReorder={vi.fn()} />);
    const card = screen.getByRole('button', { name: 'Mover Ana, posição 1 de 4' });
    card.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.keyboard(' ');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('should do nothing when the same position is chosen through the player moving by zero', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(true);
    render(<PlayerList players={players} onReorder={onReorder} />);
    await user.click(screen.getByRole('button', { name: 'Mover Ana, posição 1 de 4' }));
    expect(screen.getByRole('button', { name: 'Primeiro' })).toBeDisabled();
    expect(onReorder).not.toHaveBeenCalled();
  });

  it('should announce a failed move and show no toast', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(false);
    render(
      <ToastProbe>
        <PlayerList players={players} onReorder={onReorder} />
      </ToastProbe>
    );
    await user.click(screen.getByRole('button', { name: 'Mover Davi, posição 4 de 4' }));
    await user.click(screen.getByRole('button', { name: 'Primeiro' }));
    await waitFor(() =>
      expect(screen.getByText(/Não foi possível mover Davi/)).toBeInTheDocument()
    );
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
  });

  it('should show a toast with Undo that moves the player back', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(true);
    render(
      <ToastProbe>
        <PlayerList players={players} onReorder={onReorder} />
      </ToastProbe>
    );
    await user.click(screen.getByRole('button', { name: 'Mover Davi, posição 4 de 4' }));
    await user.click(screen.getByRole('button', { name: 'Mover para a posição 1' }));
    expect(await screen.findByText('Davi agora é a 1ª')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(onReorder).toHaveBeenLastCalledWith(0, 3);
  });

  it('should note the waitlist in the toast and dash the positions above the vagas', async () => {
    const user = userEvent.setup();
    render(
      <ToastProbe>
        <Harness onReorder={vi.fn().mockResolvedValue(true)} capacity={2} />
      </ToastProbe>
    );
    await user.click(screen.getByRole('button', { name: 'Mover Ana, posição 1 de 4' }));
    expect(
      screen.getByRole('button', { name: 'Mover para a posição 3, lista de espera' })
    ).toHaveAttribute('data-waitlist', 'true');
    await user.click(
      screen.getByRole('button', { name: 'Mover para a posição 3, lista de espera' })
    );
    expect(await screen.findByText('Ana agora é a 3ª (lista de espera)')).toBeInTheDocument();
  });

  it('should send positions of the whole list when it shows only part of it', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn().mockResolvedValue(true);
    const waiting = [createPlayer('5', 'Eva'), createPlayer('6', 'Filipe')];
    render(
      <PlayerList
        players={waiting}
        startIndex={4}
        totalCount={6}
        capacity={4}
        listLabel="Lista de espera"
        onReorder={onReorder}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Mover Eva, posição 5 de 6' }));
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Posição atual: 5 de 6');
    await user.click(screen.getByRole('button', { name: 'Mover para a posição 1' }));
    expect(onReorder).toHaveBeenCalledWith(4, 0);
  });

  it('should show the hint only when the list can be reordered', () => {
    const { rerender } = render(<PlayerList players={players} onReorder={vi.fn()} showHint />);
    expect(screen.getByText(REORDER_HINT)).toBeInTheDocument();
    expect(REORDER_HINT).toBe('Toque no cartão para mover. Segure e arraste para reordenar.');
    rerender(<PlayerList players={players} showHint />);
    expect(screen.queryByText(REORDER_HINT)).not.toBeInTheDocument();
    rerender(<PlayerList players={players} onReorder={vi.fn()} />);
    expect(screen.queryByText(REORDER_HINT)).not.toBeInTheDocument();
  });

  it('should leave a 10px strip beside the cards', () => {
    expect(css).toMatch(/\.wrap \{[^}]*padding-inline: var\(--player-list-gutter\);/);
  });

  it('should reorder after a mouse drag and announce it', async () => {
    const onReorder = vi.fn().mockResolvedValue(true);
    render(<PlayerList players={players} onReorder={onReorder} startIndex={0} />);
    const items = screen.getAllByRole('listitem');
    items.forEach((el, i) => {
      el.getBoundingClientRect = () =>
        ({ top: i * 60, bottom: i * 60 + 50, height: 50 }) as DOMRect;
    });
    const fire = (type: string, target: Element | Document, y: number) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: 10, clientY: y, button: 0 });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      act(() => {
        target.dispatchEvent(event);
      });
    };
    const card = screen.getByRole('button', { name: 'Mover Davi, posição 4 de 4' });
    fire('pointerdown', card, 205);
    fire('pointermove', document, 100);
    fire('pointermove', document, 10);
    fire('pointerup', document, 10);
    expect(onReorder).toHaveBeenCalledWith(3, 0);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Davi movido para a posição 1 de 4')
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
