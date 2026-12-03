import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { RoleSelector } from './RoleSelector';

describe('RoleSelector accessibility', () => {
  it.each(['compact', 'picker'] as const)(
    'has no violations in the %s variant',
    async (variant) => {
      const { container } = render(
        <RoleSelector variant={variant} value="attacker" onChange={() => {}} ariaLabel="Posição" />
      );
      expect(await axe(container)).toHaveNoViolations();
    }
  );

  it('has no violations with no value', async () => {
    const { container } = render(
      <RoleSelector variant="compact" value={null} onChange={() => {}} ariaLabel="Posição" />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
