import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PageState } from './PageState';
import { ApiError } from '../../api/client';
import { ERROR_MESSAGES } from '../../utils/errorMessages';

const renderState = (props: { isLoading: boolean; error: Error | null }) =>
  render(
    <MemoryRouter initialEntries={['/x']}>
      <Routes>
        <Route path="/x" element={<PageState {...props} />} />
        <Route path="/" element={<div>Home</div>} />
      </Routes>
    </MemoryRouter>
  );

describe('PageState', () => {
  it('shows a spinner while loading', () => {
    renderState({ isLoading: true, error: null });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('redirects home on a 404', () => {
    renderState({ isLoading: false, error: new ApiError(404, 'GAME_NOT_FOUND', 'x') });
    expect(screen.getByText('Home')).toBeInTheDocument();
  });

  it('shows an alert on other errors', () => {
    renderState({ isLoading: false, error: new ApiError(0, 'NETWORK_ERROR', 'x') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.NETWORK_ERROR);
  });

  it('explains the daily limit instead of a generic error', () => {
    renderState({ isLoading: false, error: new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.D1_QUOTA_EXCEEDED);
  });

  it('shows a neutral message for a generic service outage', () => {
    renderState({ isLoading: false, error: new ApiError(503, 'SERVICE_UNAVAILABLE', 'x') });
    expect(screen.getByRole('alert')).toHaveTextContent(ERROR_MESSAGES.SERVICE_UNAVAILABLE);
    expect(screen.getByRole('alert')).not.toHaveTextContent('limite de uso');
  });

  it('renders nothing when there is neither loading nor error', () => {
    const { container } = renderState({ isLoading: false, error: null });
    expect(container).toBeEmptyDOMElement();
  });
});
