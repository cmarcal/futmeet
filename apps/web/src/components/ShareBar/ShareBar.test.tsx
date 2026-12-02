import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ShareBar } from './ShareBar';
import { ToastProvider } from '../Toast';
import * as clipboard from '../../utils/clipboard';
import css from './ShareBar.module.css?raw';

const rule = (sheet: string, name: string) =>
  sheet.slice(sheet.indexOf(`.${name} {`)).split(/\r?\n\}/)[0];

const TEXT = '*Time 1* (1)\n1. Ana';

const renderBar = (text = TEXT) =>
  render(
    <ToastProvider>
      <ShareBar text={text} />
    </ToastProvider>
  );

describe('ShareBar', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('is a labelled group', () => {
    renderBar();
    expect(screen.getByRole('group', { name: 'Compartilhar resultado' })).toBeInTheDocument();
  });

  it('shows the WhatsApp brand icon on the WhatsApp link', () => {
    renderBar();
    const link = screen.getByRole('link', { name: 'Enviar resultado pelo WhatsApp' });
    expect(within(link).getByTestId('whatsapp-icon')).toBeInTheDocument();
  });

  it('copies the text and confirms with a toast', async () => {
    const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderBar();

    await userEvent.click(screen.getByRole('button', { name: /copiar resultado/i }));

    expect(copy).toHaveBeenCalledWith(TEXT);
    expect(await screen.findByText('Resultado copiado')).toBeInTheDocument();
  });

  it('tells the user when copying fails', async () => {
    vi.spyOn(clipboard, 'copyText').mockResolvedValue(false);
    renderBar();

    await userEvent.click(screen.getByRole('button', { name: /copiar resultado/i }));

    expect(await screen.findByText('Não foi possível copiar o resultado')).toBeInTheDocument();
  });

  it('links to WhatsApp with the encoded text', () => {
    renderBar();
    const link = screen.getByRole('link', { name: /whatsapp/i });
    expect(link).toHaveAttribute('href', `https://wa.me/?text=${encodeURIComponent(TEXT)}`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  describe('Web Share', () => {
    const setShare = (value: unknown) =>
      Object.defineProperty(globalThis.navigator, 'share', { value, configurable: true });

    afterEach(() => {
      Reflect.deleteProperty(globalThis.navigator, 'share');
    });

    it('is absent without navigator.share', () => {
      renderBar();
      expect(screen.queryByRole('button', { name: 'Compartilhar resultado' })).toBeNull();
    });

    it('is present with navigator.share and reachable by Tab after no other control', async () => {
      setShare(vi.fn());
      renderBar();
      await userEvent.tab();
      expect(screen.getByRole('button', { name: 'Compartilhar resultado' })).toHaveFocus();
      await userEvent.tab();
      expect(screen.getByRole('button', { name: /copiar resultado/i })).toHaveFocus();
      await userEvent.tab();
      expect(screen.getByRole('link', { name: /whatsapp/i })).toHaveFocus();
    });

    it('shares the exact text on click, Enter and Space', async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      setShare(share);
      renderBar();
      const button = screen.getByRole('button', { name: 'Compartilhar resultado' });

      await userEvent.click(button);
      button.focus();
      await userEvent.keyboard('{Enter}');
      await userEvent.keyboard(' ');

      expect(share).toHaveBeenCalledTimes(3);
      expect(share).toHaveBeenCalledWith({ text: TEXT });
    });

    it('does nothing when the user cancels', async () => {
      const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
      setShare(vi.fn().mockRejectedValue(new DOMException('cancel', 'AbortError')));
      renderBar();

      await userEvent.click(screen.getByRole('button', { name: 'Compartilhar resultado' }));

      expect(copy).not.toHaveBeenCalled();
      expect(screen.queryByText('Resultado copiado')).toBeNull();
    });

    it('falls back to copying on another failure', async () => {
      const copy = vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
      setShare(vi.fn().mockRejectedValue(new Error('boom')));
      renderBar();

      await userEvent.click(screen.getByRole('button', { name: 'Compartilhar resultado' }));

      expect(copy).toHaveBeenCalledWith(TEXT);
      expect(await screen.findByText('Resultado copiado')).toBeInTheDocument();
    });

    it('reports a failed fallback copy', async () => {
      vi.spyOn(clipboard, 'copyText').mockResolvedValue(false);
      setShare(vi.fn().mockRejectedValue(new Error('boom')));
      renderBar();

      await userEvent.click(screen.getByRole('button', { name: 'Compartilhar resultado' }));

      expect(await screen.findByText('Não foi possível copiar o resultado')).toBeInTheDocument();
    });
  });

  it('announces the copy confirmation in the status region', async () => {
    vi.spyOn(clipboard, 'copyText').mockResolvedValue(true);
    renderBar();

    await userEvent.click(screen.getByRole('button', { name: /copiar resultado/i }));

    expect(within(await screen.findByRole('status')).getByText('Resultado copiado')).toBeVisible();
  });

  it('disables copying when there is nothing to share', () => {
    renderBar('');
    expect(screen.getByRole('button', { name: /copiar resultado/i })).toBeDisabled();
  });

  it('keeps both labels on one line and drops the icons at 320 px', () => {
    expect(css).toContain('white-space: nowrap');
    expect(css).toMatch(/\.icon \{\s*display: none;[^}]*@media \(min-width: 360px\)/);
  });

  it('sits in the page flow instead of being pinned to the bottom', () => {
    expect(css).not.toContain('position: fixed');
  });

  it('gives both actions the same height and the results tokens', () => {
    expect(rule(css, 'action')).toContain('min-height: var(--size-touch-lg)');
    expect(css).toContain('var(--results-whatsapp)');
    expect(css).toContain('var(--results-outline)');
  });

  it('shows the actions without a visible group label', () => {
    renderBar();
    expect(screen.getByText('Compartilhar resultado').className).toContain('srOnly');
  });
});
