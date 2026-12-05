import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('has no violations with an invalid value typed', async () => {
    const user = userEvent.setup();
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
    await user.type(screen.getByRole('textbox', { name: 'Ir para a posição' }), '99');
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations with a 60 player list', async () => {
    const { baseElement } = render(
      <MovePlayerSheet
        open
        name="Ana"
        position={30}
        total={60}
        capacity={20}
        onSelect={() => {}}
        onClose={() => {}}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
