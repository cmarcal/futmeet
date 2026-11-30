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
    fireEvent.pointerEnter(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 3));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerLeave(toast);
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

  it('resumes with the remaining time, not a fresh duration', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    act(() => vi.advanceTimersByTime(3000));
    fireEvent.pointerEnter(toast);
    act(() => vi.advanceTimersByTime(10_000));
    fireEvent.pointerLeave(toast);
    act(() => vi.advanceTimersByTime(999));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('pauses while pressed and resumes on release', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    fireEvent.pointerDown(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 3));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerUp(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('resumes when the pointer is cancelled', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    fireEvent.pointerDown(toast);
    fireEvent.pointerCancel(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('resumes when the press is released outside the toast', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    fireEvent.pointerDown(toast);
    fireEvent.pointerLeave(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerUp(document.body);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('does not treat a touch pointer entering as hover', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    // jsdom has no PointerEvent, so the pointer type is set on a plain event.
    const enter = new Event('pointerover', { bubbles: true });
    Object.defineProperty(enter, 'pointerType', { value: 'touch' });
    act(() => {
      toast.dispatchEvent(enter);
    });
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('stays paused while focus moves between the buttons inside', () => {
    const onDismiss = setup({ actionLabel: 'Desfazer', onAction: vi.fn() });
    const action = screen.getByRole('button', { name: 'Desfazer' });
    const close = screen.getByRole('button', { name: 'Fechar aviso' });
    fireEvent.focus(action);
    fireEvent.blur(action, { relatedTarget: close });
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.blur(close);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS));
    expect(onDismiss).toHaveBeenCalledWith(7);
  });

  it('keeps pausing while any one of hover, focus or press remains', () => {
    const onDismiss = setup();
    const toast = screen.getByText('Link copiado').parentElement as HTMLElement;
    fireEvent.pointerEnter(toast);
    fireEvent.pointerDown(toast);
    fireEvent.pointerLeave(toast);
    act(() => vi.advanceTimersByTime(TOAST_DURATION_MS * 2));
    expect(onDismiss).not.toHaveBeenCalled();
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
