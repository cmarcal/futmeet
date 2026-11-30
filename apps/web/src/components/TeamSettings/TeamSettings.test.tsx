import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TeamSettings } from './TeamSettings';

const Stateful = ({ onChange }: { onChange: (count: number) => void }) => {
  const [count, setCount] = useState(4);
  return (
    <TeamSettings
      teamCount={count}
      onTeamCountChange={(next) => {
        setCount(next);
        onChange(next);
      }}
    />
  );
};

describe('TeamSettings', () => {
  it('renders a radiogroup with one radio per team count from 2 to 10', () => {
    render(<TeamSettings teamCount={3} onTeamCountChange={vi.fn()} />);
    expect(screen.getByRole('radiogroup', { name: 'Número de times' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(9);
    expect(screen.getByRole('radio', { name: '3 times' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '4 times' })).not.toBeChecked();
  });

  it('respects custom bounds', () => {
    render(<TeamSettings teamCount={2} onTeamCountChange={vi.fn()} minTeams={2} maxTeams={4} />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('calls onTeamCountChange when a segment is clicked', async () => {
    const handleChange = vi.fn();
    render(<TeamSettings teamCount={2} onTeamCountChange={handleChange} />);
    await userEvent.setup().click(screen.getByRole('radio', { name: '5 times' }));
    expect(handleChange).toHaveBeenCalledWith(5);
  });

  it('keeps only the selected radio in the tab order', () => {
    render(<TeamSettings teamCount={4} onTeamCountChange={vi.fn()} />);
    expect(screen.getByRole('radio', { name: '4 times' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('radio', { name: '5 times' })).toHaveAttribute('tabindex', '-1');
  });

  it('changes the count with the arrow keys, Home and End and moves focus', async () => {
    const handleChange = vi.fn();
    const user = userEvent.setup();
    render(<Stateful onChange={handleChange} />);
    screen.getByRole('radio', { name: '4 times' }).focus();

    await user.keyboard('{ArrowRight}');
    expect(handleChange).toHaveBeenLastCalledWith(5);
    await user.keyboard('{ArrowLeft}');
    expect(handleChange).toHaveBeenLastCalledWith(4);
    await user.keyboard('{ArrowUp}');
    expect(handleChange).toHaveBeenLastCalledWith(3);
    await user.keyboard('{Home}');
    expect(handleChange).toHaveBeenLastCalledWith(2);
    await user.keyboard('{End}');
    expect(handleChange).toHaveBeenLastCalledWith(10);
    expect(screen.getByRole('radio', { name: '10 times' })).toHaveFocus();
  });

  it('ignores other keys', async () => {
    const handleChange = vi.fn();
    render(<TeamSettings teamCount={4} onTeamCountChange={handleChange} />);
    screen.getByRole('radio', { name: '4 times' }).focus();
    await userEvent.setup().keyboard('a');
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('does not go past the bounds', async () => {
    const handleChange = vi.fn();
    render(<TeamSettings teamCount={10} onTeamCountChange={handleChange} />);
    screen.getByRole('radio', { name: '10 times' }).focus();
    await userEvent.setup().keyboard('{ArrowRight}');
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('disables every radio when disabled', async () => {
    const handleChange = vi.fn();
    render(<TeamSettings teamCount={2} onTeamCountChange={handleChange} disabled />);
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    await userEvent.setup().click(screen.getByRole('radio', { name: '3 times' }));
    expect(handleChange).not.toHaveBeenCalled();
  });
});

describe('TeamSettings layout', () => {
  it('should render every option from 2 to 10 so none depends on scrolling', () => {
    render(<TeamSettings teamCount={3} onTeamCountChange={() => undefined} />);
    const labels = screen.getAllByRole('radio').map((el) => el.textContent);
    expect(labels).toEqual(['2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });
});
