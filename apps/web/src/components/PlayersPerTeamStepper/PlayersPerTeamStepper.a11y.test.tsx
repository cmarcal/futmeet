import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayersPerTeamStepper } from './PlayersPerTeamStepper';

describe('PlayersPerTeamStepper accessibility', () => {
  it('should have no violations', async () => {
    const { container } = render(<PlayersPerTeamStepper value={6} onChange={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations when disabled', async () => {
    const { container } = render(<PlayersPerTeamStepper value={6} onChange={vi.fn()} disabled />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
