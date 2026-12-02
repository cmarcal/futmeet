import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayersPerTeamStepper } from './PlayersPerTeamStepper';
import css from './PlayersPerTeamStepper.module.css?raw';

describe('PlayersPerTeamStepper', () => {
  it('exposes a named spinbutton with its range', () => {
    render(<PlayersPerTeamStepper value={6} onChange={vi.fn()} />);
    const spin = screen.getByRole('spinbutton', { name: 'Jogadores por time' });
    expect(spin).toHaveAttribute('aria-valuenow', '6');
    expect(spin).toHaveAttribute('aria-valuemin', '1');
    expect(spin).toHaveAttribute('aria-valuemax', '15');
    expect(spin).toHaveAttribute('aria-valuetext', '6 jogadores por time');
    expect(spin).toHaveTextContent('6');
  });

  it('uses the singular in the value text for 1', () => {
    render(<PlayersPerTeamStepper value={1} onChange={vi.fn()} />);
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-valuetext', '1 jogador por time');
  });

  it('steps with the buttons', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PlayersPerTeamStepper value={6} onChange={onChange} />);
    await user.click(screen.getByRole('button', { name: 'Aumentar jogadores por time' }));
    await user.click(screen.getByRole('button', { name: 'Diminuir jogadores por time' }));
    expect(onChange).toHaveBeenNthCalledWith(1, 7);
    expect(onChange).toHaveBeenNthCalledWith(2, 5);
  });

  it('supports the keyboard: arrows, Home and End', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PlayersPerTeamStepper value={6} onChange={onChange} min={2} max={10} />);
    await user.tab();
    expect(screen.getByRole('spinbutton')).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowRight}{ArrowDown}{ArrowLeft}{Home}{End}');
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([7, 7, 5, 5, 2, 10]);
  });

  it('ignores unrelated keys', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PlayersPerTeamStepper value={6} onChange={onChange} />);
    await user.tab();
    await user.keyboard('a{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('stops at the bounds', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<PlayersPerTeamStepper value={1} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Diminuir jogadores por time' })).toBeDisabled();
    await user.tab();
    await user.keyboard('{ArrowDown}{Home}');
    rerender(<PlayersPerTeamStepper value={15} onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Aumentar jogadores por time' })).toBeDisabled();
    await user.keyboard('{ArrowUp}{End}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does nothing when disabled', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<PlayersPerTeamStepper value={6} onChange={onChange} disabled />);
    expect(screen.getByRole('button', { name: 'Aumentar jogadores por time' })).toBeDisabled();
    screen.getByRole('spinbutton').focus();
    await user.keyboard('{ArrowUp}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps 44px touch targets and uses tokens only', () => {
    expect(css).toContain('var(--size-touch)');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('puts the label and the stepper on one row, with the stepper kept compact on the right', () => {
    const container = css.slice(css.indexOf('.container {'), css.indexOf('.label {'));
    expect(container).toContain('flex-direction: row');
    expect(container).toContain('justify-content: space-between');
    expect(css.slice(css.indexOf('.stepper {'), css.indexOf('.button {'))).toContain(
      'flex: 0 0 auto'
    );
  });

  it('draws the keys lighter than the track', () => {
    expect(css.slice(css.indexOf('.stepper {'), css.indexOf('.button {'))).toContain(
      'var(--color-control-track)'
    );
    expect(css.slice(css.indexOf('.button {'), css.indexOf('.value {'))).toContain(
      'var(--color-control-key)'
    );
  });
});
