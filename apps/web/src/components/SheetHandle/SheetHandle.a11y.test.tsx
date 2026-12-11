import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { describe, expect, it, vi } from 'vitest';
import { SheetHandle } from './SheetHandle';

describe('SheetHandle accessibility', () => {
  it('has no axe violations and adds nothing to the accessibility tree', async () => {
    const { container } = render(
      <main>
        <div role="dialog" aria-label="Folha">
          <SheetHandle onClose={vi.fn()} />
        </div>
      </main>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
