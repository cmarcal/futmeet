import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ConfirmStartSheet } from './ConfirmStartSheet';

const renderSheet = (isStarting: boolean) =>
  render(
    <ConfirmStartSheet
      open
      playerCount={6}
      isStarting={isStarting}
      onConfirm={() => {}}
      onCancel={() => {}}
    />
  );

describe('ConfirmStartSheet accessibility', () => {
  it('has no violations when open', async () => {
    const { baseElement } = renderSheet(false);
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations while starting', async () => {
    const { baseElement } = renderSheet(true);
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
