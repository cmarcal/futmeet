import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CapacityMeter, type CapacityMeterProps } from './CapacityMeter';
import css from './CapacityMeter.module.css?raw';

const renderMeter = (props: Partial<CapacityMeterProps> = {}) => {
  const onChange = vi.fn();
  const onSetLimit = vi.fn();
  render(
    <CapacityMeter
      playerCount={8}
      maxPlayers={12}
      onChange={onChange}
      onSetLimit={onSetLimit}
      {...props}
    />
  );
  return { onChange, onSetLimit };
};

describe('CapacityMeter', () => {
  it('shows the count against the vagas and a labelled progress bar', () => {
    renderMeter();
    expect(screen.getByText('8 / 12')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'na lista' });
    expect(bar).toHaveAttribute('value', '8');
    expect(bar).toHaveAttribute('max', '12');
    expect(bar).toHaveAttribute('aria-valuetext', '8 de 12 vagas na lista');
  });

  it('caps the filled count at the vagas when players are waiting', () => {
    renderMeter({ playerCount: 14 });
    expect(screen.getByText('12 / 12')).toHaveAttribute('data-full', 'true');
    expect(screen.getByRole('progressbar')).toHaveAttribute('value', '12');
  });

  it('is not marked full under the limit', () => {
    renderMeter();
    expect(screen.getByText('8 / 12')).toHaveAttribute('data-full', 'false');
  });

  it('shows "Sem limite" and a button to set vagas when there is no limit', async () => {
    const { onSetLimit, onChange } = renderMeter({ maxPlayers: null });
    expect(screen.getByText('Sem limite')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aumentar vagas' })).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Definir vagas' }));
    expect(onSetLimit).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('steps the vagas by one with the buttons', async () => {
    const user = userEvent.setup();
    const { onChange } = renderMeter();
    await user.click(screen.getByRole('button', { name: 'Aumentar vagas' }));
    await user.click(screen.getByRole('button', { name: 'Diminuir vagas' }));
    expect(onChange.mock.calls.map((call) => call[0])).toEqual([13, 11]);
  });

  it('disables minus at 2 and plus at 100', () => {
    const { unmount } = render(
      <CapacityMeter playerCount={0} maxPlayers={2} onChange={vi.fn()} onSetLimit={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Diminuir vagas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Aumentar vagas' })).toBeEnabled();
    unmount();
    render(
      <CapacityMeter playerCount={0} maxPlayers={100} onChange={vi.fn()} onSetLimit={vi.fn()} />
    );
    expect(screen.getByRole('button', { name: 'Aumentar vagas' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Diminuir vagas' })).toBeEnabled();
  });

  it('is reachable and works from the keyboard', async () => {
    const user = userEvent.setup();
    const { onChange } = renderMeter();
    await user.tab();
    const minus = screen.getByRole('button', { name: 'Diminuir vagas' });
    expect(minus).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowLeft}{ArrowRight}{ArrowDown}');
    expect(onChange.mock.calls.map((call) => call[0])).toEqual([13, 11, 13, 11]);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(11);
    await user.keyboard('x');
    expect(onChange).toHaveBeenCalledTimes(5);
  });

  it('does not step past the limits from the keyboard', async () => {
    const user = userEvent.setup();
    const { onChange } = renderMeter({ maxPlayers: 2 });
    await user.tab();
    await user.tab();
    await user.keyboard('{ArrowDown}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores every step while disabled', async () => {
    const user = userEvent.setup();
    const { onChange } = renderMeter({ disabled: true });
    expect(screen.getByRole('button', { name: 'Aumentar vagas' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Aumentar vagas' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('draws the bar on the dark control track with the primary fill', () => {
    expect(css).toMatch(/[.]bar [{][^}]*background-color: var[(]--color-control-track[)]/);
    expect(css).toMatch(/::-webkit-progress-value [{][^}]*var[(]--color-primary[)]/);
    expect(css).toMatch(/::-moz-progress-bar [{][^}]*var[(]--color-primary[)]/);
  });

  it('styles with tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/var\(--palette-/);
  });
});

describe('CapacityMeter embedded', () => {
  it('drops its own card chrome when embedded, with and without a limit', () => {
    const { rerender } = render(
      <CapacityMeter
        playerCount={2}
        maxPlayers={null}
        onChange={vi.fn()}
        onSetLimit={vi.fn()}
        embedded
      />
    );
    expect(screen.getByRole('region', { name: 'Vagas da partida' })).toHaveAttribute(
      'data-embedded',
      'true'
    );
    rerender(
      <CapacityMeter
        playerCount={2}
        maxPlayers={4}
        onChange={vi.fn()}
        onSetLimit={vi.fn()}
        embedded
      />
    );
    expect(screen.getByRole('region', { name: 'Vagas da partida' })).toHaveAttribute(
      'data-embedded',
      'true'
    );
  });

  it('keeps the card chrome by default', () => {
    renderMeter();
    expect(screen.getByRole('region', { name: 'Vagas da partida' })).toHaveAttribute(
      'data-embedded',
      'false'
    );
  });

  it('resets background, border and padding in embedded mode', () => {
    expect(css).toMatch(/data-embedded='true'[^}]*background: none/);
    expect(css).toMatch(/data-embedded='true'[^}]*border: 0/);
  });

  it('keeps the embedded rows tight, one small gap above and below', () => {
    expect(css).toMatch(/data-embedded='true'[^}]*padding: var[(]--spacing-xs[)] 0/);
  });
});
