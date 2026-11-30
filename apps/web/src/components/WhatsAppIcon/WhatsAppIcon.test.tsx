import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WhatsAppIcon } from './WhatsAppIcon';

describe('WhatsAppIcon', () => {
  it('is decorative and defaults to 16px', () => {
    render(<WhatsAppIcon />);
    const icon = screen.getByTestId('whatsapp-icon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('width', '16');
    expect(icon).toHaveAttribute('height', '16');
    expect(icon).toHaveAttribute('fill', 'currentColor');
  });

  it('honours the size prop', () => {
    render(<WhatsAppIcon size={24} />);
    expect(screen.getByTestId('whatsapp-icon')).toHaveAttribute('width', '24');
  });
});
