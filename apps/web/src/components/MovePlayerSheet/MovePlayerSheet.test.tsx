import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MovePlayerSheet, ORDER_LEGEND, waitlistLegend } from './MovePlayerSheet';

const setup = (props: Partial<React.ComponentProps<typeof MovePlayerSheet>> = {}) => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <MovePlayerSheet
      open
      name="Ana"
      position={3}
      total={9}
      onSelect={onSelect}
      onClose={onClose}
      {...props}
    />
  );
  return { onSelect, onClose, ...view };
};

const field = () => screen.getByRole('textbox', { name: 'Ir para a posição' });
const submit = () => screen.getByRole('button', { name: 'Mover' });
const hint = () => screen.getByRole('status');

describe('MovePlayerSheet', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a modal dialog titled with the player and the current position', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Mover Ana' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Posição atual: 3 de 9');
  });

  it('moves the focus into the dialog and returns it to the opener on close', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { rerender } = render(
      <MovePlayerSheet
        open
        name="Ana"
        position={3}
        total={9}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(field()).toHaveFocus();
    rerender(
      <MovePlayerSheet
        open={false}
        name="Ana"
        position={3}
        total={9}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('closes on Escape, on the scrim and on the close button', async () => {
    const user = userEvent.setup();
    const { onClose, container } = setup();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(container.querySelector('[aria-hidden="true"][class*="scrim"]') as Element);
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('traps Tab inside the dialog in both directions', async () => {
    const user = userEvent.setup();
    setup();
    const close = screen.getByRole('button', { name: 'Fechar' });
    close.focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Primeiro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
  });

  it('wraps Shift+Tab from the dialog itself to the last button', async () => {
    const user = userEvent.setup();
    setup();
    screen.getByRole('dialog').focus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
  });

  it('focuses the field when the sheet opens', () => {
    setup();
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute('inputmode', 'numeric');
  });

  it('offers four quick moves with their targets', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.click(screen.getByRole('button', { name: 'Primeiro' }));
    await user.click(screen.getByRole('button', { name: 'Subir 1' }));
    await user.click(screen.getByRole('button', { name: 'Descer 1' }));
    await user.click(screen.getByRole('button', { name: 'Último' }));
    expect(onSelect.mock.calls.map(([index]) => index)).toEqual([0, 1, 3, 8]);
  });

  it('disables the quick moves that change nothing', () => {
    setup({ position: 1 });
    expect(screen.getByRole('button', { name: 'Primeiro' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Subir 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descer 1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Último' })).toBeEnabled();
  });

  it('has no per-place buttons, however long the list is', () => {
    const count = (total: number) => {
      const { unmount } = setup({ total, position: 2 });
      const n = screen.getAllByRole('button').length;
      unmount();
      return n;
    };
    expect(count(9)).toBe(count(60));
    expect(screen.queryByRole('group', { name: 'Escolher posição' })).not.toBeInTheDocument();
  });

  it('shows the maximum beside the field and the current place when empty', () => {
    setup({ total: 18, position: 4 });
    expect(screen.getByText('de 18')).toBeInTheDocument();
    expect(hint()).toHaveTextContent('Posição atual: 4. Máximo: 18.');
    expect(field()).toHaveAccessibleDescription('Posição atual: 4. Máximo: 18.');
    expect(field()).toHaveAttribute('aria-invalid', 'false');
    expect(submit()).toBeDisabled();
  });

  it.each([
    ['1', 0],
    ['2', 1],
    ['9', 8],
    [' 5 ', 4],
  ])('moves to the zero-based index for %j with the button', async (typed, index) => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), typed);
    expect(submit()).toBeEnabled();
    await user.click(submit());
    expect(onSelect).toHaveBeenCalledWith(index);
  });

  it('moves with Enter', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), '7{Enter}');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(6);
  });

  it.each(['0', '10', '99', '-1'])('refuses %s with a range message', async (typed) => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), `${typed}{Enter}`);
    expect(hint()).toHaveTextContent('Digite de 1 a 9.');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(submit()).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each(['abc', '2.5', '2,5', '1e1'])('refuses %s as not a whole number', async (typed) => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), `${typed}{Enter}`);
    expect(hint()).toHaveTextContent('Digite só números inteiros, de 1 a 9.');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(submit()).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('treats whitespace as empty', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), '   {Enter}');
    expect(hint()).toHaveTextContent('Posição atual: 3. Máximo: 9.');
    expect(field()).toHaveAttribute('aria-invalid', 'false');
    expect(submit()).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('keeps Mover disabled on the current place and says so', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.type(field(), '3{Enter}');
    expect(hint()).toHaveTextContent('Ana já está na posição 3.');
    expect(field()).toHaveAttribute('aria-invalid', 'false');
    expect(submit()).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('says where the player goes', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(field(), '5');
    expect(hint()).toHaveTextContent('Ana vai para a posição 5.');
  });

  it('says the place is in the waitlist only above the vagas', async () => {
    const user = userEvent.setup();
    setup({ capacity: 6 });
    await user.type(field(), '6');
    expect(hint()).toHaveTextContent('Ana vai para a posição 6.');
    await user.clear(field());
    await user.type(field(), '7');
    expect(hint()).toHaveTextContent('Posição 7: fica na lista de espera.');
    expect(submit()).toBeEnabled();
  });

  it('never mentions the waitlist without vagas', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(field(), '9');
    expect(hint()).not.toHaveTextContent('lista de espera');
  });

  it('clears the field when the sheet is opened again', () => {
    const props = { name: 'Ana', position: 3, total: 9, onSelect: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<MovePlayerSheet open {...props} />);
    rerender(<MovePlayerSheet open {...props} />);
    rerender(<MovePlayerSheet open={false} {...props} />);
    rerender(<MovePlayerSheet open {...props} />);
    expect(field()).toHaveValue('');
  });

  it('keeps the label, the field row and the hint in one spaced form', () => {
    setup();
    const form = field().closest('form') as HTMLFormElement;
    expect(form.className).toMatch(/form/);
    expect(form).toContainElement(screen.getByText('Ir para a posição'));
    expect(form).toContainElement(submit());
    expect(form).toContainElement(hint());
  });

  it('explains the waitlist limit in the legend', () => {
    setup({ capacity: 6 });
    expect(screen.getByText(waitlistLegend(6))).toBeInTheDocument();
    expect(waitlistLegend(6)).toBe('Posições acima de 6 vagas ficam na lista de espera.');
  });

  it('shows the order legend without a limit', () => {
    setup();
    expect(screen.getByText(ORDER_LEGEND)).toBeInTheDocument();
    expect(ORDER_LEGEND).toBe('A posição define a ordem da lista antes do sorteio.');
  });

  it('shows the order legend when every position fits in the vagas', () => {
    setup({ capacity: 12 });
    expect(screen.getByText(ORDER_LEGEND)).toBeInTheDocument();
  });
});
