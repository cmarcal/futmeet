import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { PlayerInput } from './PlayerInput';

describe('PlayerInput accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(<PlayerInput onSubmit={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
