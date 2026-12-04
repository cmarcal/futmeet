import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { CapacityMeter } from './CapacityMeter';

describe('CapacityMeter accessibility', () => {
  it('has no violations with a limit', async () => {
    const { container } = render(
      <CapacityMeter playerCount={8} maxPlayers={12} onChange={vi.fn()} onSetLimit={vi.fn()} />
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations without a limit', async () => {
    const { container } = render(
      <CapacityMeter playerCount={8} maxPlayers={null} onChange={vi.fn()} onSetLimit={vi.fn()} />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
