import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { TeamSettings } from './TeamSettings';

describe('TeamSettings accessibility', () => {
  it('should have no violations', async () => {
    const { container } = render(<TeamSettings teamCount={3} onTeamCountChange={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations when disabled', async () => {
    const { container } = render(
      <TeamSettings teamCount={3} onTeamCountChange={vi.fn()} disabled />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
