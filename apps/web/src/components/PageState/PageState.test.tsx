import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PageState, NotFoundState } from './PageState';
import type { PageStateProps } from './PageState';
import { ApiError } from '../../api/client';
import { ERROR_MESSAGES } from '../../utils/errorMessages';

const renderState = (props: PageStateProps) =>
  render(
    <MemoryRouter initialEntries={['/x']}>
      <Routes>
        <Route path="/x" element={<PageState {...props} />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('PageState', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows a busy skeleton with a hidden loading label while loading', () => {
    renderState({ isLoading: true, error: null });
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveTextContent('Carregando');
  });

  it('shows a not found state with a way home on a 404', async () => {
    renderState({ isLoading: false, error: new ApiError(404, 'GAME_NOT_FOUND', 'x') });
    expect(screen.getByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Voltar ao início/ }));
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('names the room when the subject is a room', () => {
    renderState({ isLoading: false, error: new ApiError(404, 'X', 'x'), subject: 'room' });
    expect(screen.getByRole('heading', { name: 'Sala não encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.ROOM_NOT_FOUND);
  });

  it('names the page when the subject is a page', () => {
    render(
      <MemoryRouter>
        <NotFoundState subject="page" />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.PAGE_NOT_FOUND);
  });

  it('treats an invalid id (400) as not found', () => {
    renderState({ isLoading: false, error: new ApiError(400, 'BAD_REQUEST', 'x') });
    expect(screen.getByRole('heading', { name: 'Jogo não encontrado' })).toBeInTheDocument();
  });

  it('shows the connection message with a retry action', async () => {
    const onRetry = vi.fn();
    renderState({ isLoading: false, error: new ApiError(0, 'NETWORK_ERROR', 'x'), onRetry });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.NETWORK_ERROR);
    expect(screen.getByRole('heading', { name: 'Sem conexão' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('explains the daily limit instead of a generic error', () => {
    renderState({ isLoading: false, error: new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.D1_QUOTA_EXCEEDED);
    expect(screen.getByRole('heading', { name: 'Limite diário atingido' })).toBeInTheDocument();
  });

  it('shows a neutral message for a generic service outage', () => {
    renderState({ isLoading: false, error: new ApiError(503, 'SERVICE_UNAVAILABLE', 'x') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    expect(screen.getByRole('alert')).not.toHaveTextContent('limite de uso');
  });

  it('falls back to the generic message and reloads by default on retry', async () => {
    const reload = vi.fn();
    vi.spyOn(globalThis, 'location', 'get').mockReturnValue({ reload } as unknown as Location);
    renderState({ isLoading: false, error: new Error('boom') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.UNKNOWN_ERROR);
    await userEvent.click(screen.getByRole('button', { name: /Tentar novamente/ }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('renders nothing when there is neither loading nor error', () => {
    const { container } = renderState({ isLoading: false, error: null });
    expect(container).toBeEmptyDOMElement();
  });
});
