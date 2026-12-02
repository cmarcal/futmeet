import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameMenu } from './GameMenu';
import css from './GameMenu.module.css?raw';

describe('GameMenu', () => {
  it('starts closed with an accessible trigger', () => {
    render(<GameMenu onNewGame={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Mais opções' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('opens the menu and focuses the first item', async () => {
    render(<GameMenu onNewGame={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mais opções' }));
    expect(screen.getByRole('button', { name: 'Mais opções' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(screen.getByRole('menuitem', { name: 'Nova Partida' })).toHaveFocus();
  });

  it('calls onNewGame and closes', async () => {
    const handleNewGame = vi.fn();
    render(<GameMenu onNewGame={handleNewGame} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.click(screen.getByRole('menuitem', { name: 'Nova Partida' }));
    expect(handleNewGame).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('returns focus to the trigger after Nova Partida is activated', async () => {
    render(<GameMenu onNewGame={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Mais opções' })).toHaveFocus();
  });

  it('closes when Tab moves focus out of the menu', async () => {
    render(<GameMenu onNewGame={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.tab();
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<GameMenu onNewGame={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mais opções' })).toHaveFocus();
  });

  it('closes on an outside click', async () => {
    render(
      <>
        <button type="button">fora</button>
        <GameMenu onNewGame={vi.fn()} />
      </>
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Mais opções' }));
    await user.click(screen.getByRole('button', { name: 'fora' }));
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  });

  it('disables the item while pending', async () => {
    render(<GameMenu onNewGame={vi.fn()} pending />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mais opções' }));
    expect(screen.getByRole('menuitem', { name: 'Nova Partida' })).toBeDisabled();
  });

  it('shows the trigger as a bordered tile', () => {
    const trigger = css.slice(css.indexOf('.trigger {'), css.indexOf('.menu {'));
    expect(trigger).toContain('border: 1px solid var(--color-border-subtle)');
    expect(trigger).toContain('var(--pitch-card-fill)');
  });
});
