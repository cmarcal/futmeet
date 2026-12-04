import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmStartSheet } from './ConfirmStartSheet';
import css from './ConfirmStartSheet.module.css?raw';

const setup = (props: Partial<Parameters<typeof ConfirmStartSheet>[0]> = {}) => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <ConfirmStartSheet
      open
      playerCount={6}
      isStarting={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />
  );
  return { onConfirm, onCancel, ...view };
};

const scrim = (container: HTMLElement) => container.querySelector('[aria-hidden="true"]');

describe('ConfirmStartSheet', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the dialog with title, description and both buttons', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Começar nova partida?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const description = document.getElementById(dialog.getAttribute('aria-describedby') ?? '');
    expect(description).toHaveTextContent(
      'Você está prestes a começar uma nova partida com 6 jogadores. A sala de espera será fechada.'
    );
    expect(screen.getByRole('button', { name: 'Criar partida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
  });

  it('uses the singular for one player', () => {
    setup({ playerCount: 1 });
    expect(screen.getByText('1 jogador')).toBeInTheDocument();
  });

  it('calls onConfirm once from the confirm button', async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Criar partida' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel once from the cancel button', async () => {
    const { onConfirm, onCancel } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('cancels on Escape and on a scrim click', async () => {
    const { onCancel, container } = setup();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    await userEvent.click(scrim(container) as Element);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('focuses Cancelar first', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('keeps Tab and Shift+Tab inside the sheet', async () => {
    setup();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Criar partida' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Criar partida' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('returns focus to the opener when it closes', async () => {
    const Host = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          <ConfirmStartSheet
            open={open}
            playerCount={3}
            isStarting={false}
            onConfirm={() => {}}
            onCancel={() => setOpen(false)}
          />
        </>
      );
    };
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Abrir' });
    await userEvent.click(opener);
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(opener).toHaveFocus();
  });

  describe('while starting', () => {
    it('disables both buttons and shows the progress label', () => {
      setup({ isStarting: true });
      expect(screen.getByRole('button', { name: 'Criando partida' })).toBeDisabled();
      expect(screen.getByText('Criando partida...')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    });

    it('ignores Escape, scrim clicks and extra confirm clicks', async () => {
      const { onCancel, onConfirm, container } = setup({ isStarting: true });
      await userEvent.keyboard('{Escape}');
      await userEvent.click(scrim(container) as Element);
      await userEvent.click(screen.getByRole('button', { name: 'Criando partida' }));
      expect(onCancel).not.toHaveBeenCalled();
      expect(onConfirm).not.toHaveBeenCalled();
    });
  });

  it('is styled as a bottom sheet above the action bar, centred from the tablet width', () => {
    expect(css).toMatch(/\.root \{[^}]*z-index: 200/);
    expect(css).toContain("@import '../../styles/media.css'");
    expect(css).toContain('var(--color-scrim)');
    expect(css).toContain('env(safe-area-inset-bottom)');
    expect(css).toContain('var(--shadow-sheet)');
    expect(css).toMatch(
      /@media \(--tablet\)[^]*width: 100%;[^]*max-width: var\(--content-max-width-narrow\);[^]*margin: 0 auto/
    );
    expect(css).toMatch(/prefers-reduced-motion[^]*animation: none/);
  });
});
