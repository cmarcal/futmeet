import { describe, it, expect, vi, beforeEach } from 'vitest';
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
