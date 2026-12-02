import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { GameNotFound } from './GameNotFound';
import { ERROR_MESSAGES } from '../../utils/errorMessages';

const renderScreen = () =>
  render(
    <MemoryRouter initialEntries={['/game/x']}>
      <Routes>
        <Route path="/game/x" element={<GameNotFound />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('GameNotFound', () => {
  it('shows the title and message in an alert inside the main landmark', () => {
    renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: 'Jogo não encontrado' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.GAME_NOT_FOUND);
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('shows the brand name', () => {
    renderScreen();
    expect(screen.getByText('FutMeet')).toBeInTheDocument();
  });

  it('hides the decorative pitch and card from assistive tech', () => {
    renderScreen();
    expect(screen.getByTestId('game-not-found-art')).toHaveAttribute('aria-hidden', 'true');
  });

  it('hides the pitch corner decoration from assistive tech', () => {
    const { container } = renderScreen();
    const decor = container.querySelectorAll('[aria-hidden="true"]');
    expect(decor.length).toBeGreaterThanOrEqual(5);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('renders no light loading state', () => {
    renderScreen();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('goes home on click', async () => {
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao início' }));
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('goes home with the keyboard', async () => {
    renderScreen();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Home')).toBeInTheDocument();
  });
});
