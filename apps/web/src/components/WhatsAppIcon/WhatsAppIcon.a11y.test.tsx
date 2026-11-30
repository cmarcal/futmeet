import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { WhatsAppIcon } from './WhatsAppIcon';

describe('WhatsAppIcon accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <button type="button" aria-label="WhatsApp">
        <WhatsAppIcon />
      </button>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
