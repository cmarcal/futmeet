import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RoomAlreadyStarted } from './RoomAlreadyStarted';

const GAME_ID = 'abcdefghijklmnopqrstu';

const renderScreen = () =>
  render(
    <MemoryRouter initialEntries={['/waiting-room/x']}>
      <Routes>
        <Route path="/waiting-room/x" element={<RoomAlreadyStarted gameId={GAME_ID} />} />
        <Route path="/game/:gameId" element={<div>Game page</div>} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('RoomAlreadyStarted', () => {
  it('shows the title and the message inside the main landmark', () => {
    renderScreen();
    expect(screen.getByRole('heading', { level: 1, name: 'Partida já iniciada' })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('O jogo já está começando.');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByText('FutMeet')).toBeInTheDocument();
  });

  it('hides the decorative pitch from assistive tech', () => {
    renderScreen();
    expect(screen.getByTestId('room-already-started-art')).toHaveAttribute('aria-hidden', 'true');
  });

  it('goes to the game on click', async () => {
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Ir para o jogo' }));
    expect(screen.getByText('Game page')).toBeInTheDocument();
  });

  it('goes home on click', async () => {
    renderScreen();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao início' }));
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('goes to the game with Enter and with Space', async () => {
    renderScreen();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Ir para o jogo' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Game page')).toBeInTheDocument();
  });

  it('goes home with Space', async () => {
    renderScreen();
    screen.getByRole('button', { name: 'Voltar ao início' }).focus();
    await userEvent.keyboard(' ');
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('ignores other keys on the buttons', async () => {
    renderScreen();
    screen.getByRole('button', { name: 'Ir para o jogo' }).focus();
    await userEvent.keyboard('a');
    expect(screen.queryByText('Game page')).not.toBeInTheDocument();
  });
});
