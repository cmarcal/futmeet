import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { Toast, TOAST_DURATION_MS } from './Toast';

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = (extra: { actionLabel?: string; onAction?: () => void } = {}) => {
    const onDismiss = vi.fn();
    render(<Toast toast={{ id: 7, message: 'Link copiado', ...extra }} onDismiss={onDismiss} />);
    return onDismiss;
  };

  it('dismisses itself after the duration', () => {
    const onDismiss = setup();
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS - 1));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('pauses while hovered and resumes on leave', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    fireEvent.mouseEnter(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 3));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseLeave(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('pauses while focus is inside and resumes on blur', () => {
    const onDismiss = setup();
    const close = screen.getByRole('button', { name: 'Fechar aviso' });
    fireEvent.focus(close);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.blur(close);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('runs the action and dismisses', () => {
    const onAction = vi.fn();
    const onDismiss = setup({ actionLabel: 'Desfazer', onAction });
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('has no action button without an action label', () => {
    setup();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('closes from the close button', () => {
    const onDismiss = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });
});
