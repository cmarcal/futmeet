import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { ToastProvider, useToast, MAX_VISIBLE_TOASTS } from './ToastProvider';
import type { ShowToastOptions } from './ToastProvider';
import { TOAST_DURATION_MS } from './Toast';

const Trigger = ({ options }: { options: ShowToastOptions }) => {
  const { showToast } = useToast();
  return (
    <button type="button" onClick={() => showToast(options)}>
      show {options.message}
    </button>
  );
};

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('announces toasts in a polite status region', () => {
    render(
      <ToastProvider>
        <Trigger options={{ message: 'Link copiado' }} />
      </ToastProvider>
    );
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    fireEvent.click(screen.getByText('show Link copiado'));
    expect(region).toHaveTextContent('Link copiado');
  });

  it('removes a toast after the auto-dismiss delay', () => {
    render(
      <ToastProvider>
        <Trigger options={{ message: 'Pronto' }} />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText('show Pronto'));
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps only the most recent toasts', () => {
    const { rerender } = render(
      <ToastProvider>
        <Trigger options={{ message: 'a' }} />
      </ToastProvider>
    );
    const messages = ['a', 'b', 'c', 'd'];
    messages.forEach((message) => {
      rerender(
        <ToastProvider>
          <Trigger options={{ message }} />
        </ToastProvider>
      );
      fireEvent.click(screen.getByText(`show ${message}`));
    });
    const region = screen.getByRole('status');
    expect(MAX_VISIBLE_TOASTS).toBe(3);
    expect(region).not.toHaveTextContent('a');
    expect(region).toHaveTextContent('bcd');
  });

  it('runs the action once and closes the toast', () => {
    const onAction = vi.fn();
    render(
      <ToastProvider>
        <Trigger options={{ message: 'Removido', actionLabel: 'Desfazer', onAction }} />
      </ToastProvider>
    );
    fireEvent.click(screen.getByText('show Removido'));
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
  });

  it('does not move focus or trap it', () => {
    render(
      <ToastProvider>
        <Trigger options={{ message: 'Aviso' }} />
      </ToastProvider>
    );
    const trigger = screen.getByText('show Aviso');
    trigger.focus();
    fireEvent.click(trigger);
    expect(trigger).toHaveFocus();
  });

  it('is a harmless no-op without a provider', () => {
    render(<Trigger options={{ message: 'Solto' }} />);
    fireEvent.click(screen.getByText('show Solto'));
    expect(screen.queryByText('Solto', { selector: 'p' })).not.toBeInTheDocument();
  });

  it('closes the toasts when the route changes', () => {
    const GoElsewhere = () => {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate('/other')}>
          go
        </button>
      );
    };
    render(
      <MemoryRouter>
        <ToastProvider>
          <Trigger options={{ message: 'Removido', actionLabel: 'Desfazer' }} />
          <GoElsewhere />
        </ToastProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('show Removido'));
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    fireEvent.click(screen.getByText('go'));
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
  });
});
