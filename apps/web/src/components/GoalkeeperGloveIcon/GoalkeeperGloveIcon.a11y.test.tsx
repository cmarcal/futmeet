import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { GoalkeeperGloveIcon } from './GoalkeeperGloveIcon';

describe('GoalkeeperGloveIcon accessibility', () => {
  it('has no violations next to a label', async () => {
    const { container } = render(
      <button type="button" aria-label="Goleiro">
        <GoalkeeperGloveIcon size={16} />
      </button>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
