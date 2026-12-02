import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../Toast';
import { ShareSection } from './ShareSection';
import * as copyModule from '../../utils/copyText';
import css from './ShareSection.module.css?raw';

vi.mock('../../utils/copyText');

const TEXT = 'FutMeet - Sala de Espera\n\nhttp://x/room';

const renderSection = (onShareWhatsApp = vi.fn()) =>
  render(
    <ToastProvider>
      <ShareSection getShareText={() => TEXT} onShareWhatsApp={onShareWhatsApp} />
    </ToastProvider>
  );

beforeEach(() => {
  vi.resetAllMocks();
});

describe('ShareSection', () => {
  it('should copy the invite text and confirm it in a live region', async () => {
    vi.mocked(copyModule.copyText).mockResolvedValue(true);
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Copiar link da sala' }));

    expect(copyModule.copyText).toHaveBeenCalledWith(TEXT);
    expect(await screen.findByText('Convite copiado')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Convite copiado');
  });

  it('should tell the user when copying fails', async () => {
    vi.mocked(copyModule.copyText).mockResolvedValue(false);
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Copiar link da sala' }));

    expect(await screen.findByText('Não foi possível copiar o convite')).toBeInTheDocument();
  });

  it('should show the WhatsApp brand icon on the WhatsApp button', () => {
    renderSection();

    const button = screen.getByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' });
    expect(within(button).getByTestId('whatsapp-icon')).toBeInTheDocument();
    expect(within(button).getByText('WhatsApp')).toBeInTheDocument();
  });

  it('should call the WhatsApp handler', async () => {
    const onShareWhatsApp = vi.fn();
    const user = userEvent.setup();
    renderSection(onShareWhatsApp);

    await user.click(
      screen.getByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' })
    );

    expect(onShareWhatsApp).toHaveBeenCalledTimes(1);
  });

  it('shows one slim invite row with the Convidar label and short visible names', () => {
    renderSection();

    const group = screen.getByRole('region', { name: 'Compartilhar sala' });
    expect(within(group).getByText('Convidar')).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: 'Copiar link da sala' })).getByText('Copiar')
    ).toBeInTheDocument();
    expect(screen.queryByText('Envie o link para o grupo.')).not.toBeInTheDocument();
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });

  it('shows the two actions as pills with no divider', () => {
    renderSection();

    const group = screen.getByRole('region', { name: 'Compartilhar sala' });
    expect(group.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(css).toMatch(/[.]action [{][^]*border-radius: var[(]--radius-full[)]/);
    expect(css).toMatch(/[.]action [{][^]*background-color: var[(]--color-primary-container[)]/);
  });

  it('keeps the row about 40px high and the icon gap on the spacing scale', () => {
    expect(css).toMatch(/[.]section [{][^]*min-height: var[(]--size-control-compact[)]/);
    expect(css).toMatch(/[.]action [{][^]*gap: var[(]--spacing-sm[)]/);
    expect(css).toMatch(/[.]action [{][^]*&:focus-visible/);
  });
});
