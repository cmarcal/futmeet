import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MovePlayerSheet } from './MovePlayerSheet';

describe('MovePlayerSheet accessibility', () => {
  it('has no violations with a limit', async () => {
    const { baseElement } = render(
      <MovePlayerSheet
        open
        name="Ana"
        position={3}
        total={9}
        capacity={6}
        onSelect={() => {}}
        onClose={() => {}}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations without a limit', async () => {
    const { baseElement } = render(
      <MovePlayerSheet
        open
        name="Ana"
        position={1}
        total={4}
        onSelect={() => {}}
        onClose={() => {}}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
