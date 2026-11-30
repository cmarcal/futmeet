import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '../Toast';
import { ShareSection } from './ShareSection';
import * as copyModule from '../../utils/copyText';

vi.mock('../../utils/copyText');

const renderSection = (onShareWhatsApp = vi.fn()) =>
  render(
    <ToastProvider>
      <ShareSection onShareWhatsApp={onShareWhatsApp} />
    </ToastProvider>
  );

beforeEach(() => {
  vi.resetAllMocks();
});

describe('ShareSection', () => {
  it('should copy the current link and confirm it in a live region', async () => {
    vi.mocked(copyModule.copyText).mockResolvedValue(true);
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Copiar link da sala' }));

    expect(copyModule.copyText).toHaveBeenCalledWith(globalThis.location.href);
    expect(await screen.findByText('Link copiado')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Link copiado');
  });

  it('should tell the user when copying fails', async () => {
    vi.mocked(copyModule.copyText).mockResolvedValue(false);
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Copiar link da sala' }));

    expect(await screen.findByText('Não foi possível copiar o link')).toBeInTheDocument();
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

  it('renders both share buttons with the compact Button size', () => {
    renderSection();
    expect(screen.getByRole('button', { name: 'Copiar link da sala' }).className).toContain(
      'compact'
    );
    expect(
      screen.getByRole('button', { name: 'Compartilhar sala de espera via WhatsApp' }).className
    ).toContain('compact');
  });
});
