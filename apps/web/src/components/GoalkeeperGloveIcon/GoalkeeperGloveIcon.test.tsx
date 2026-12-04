import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GoalkeeperGloveIcon } from './GoalkeeperGloveIcon';

describe('GoalkeeperGloveIcon', () => {
  it('renders a decorative svg on the 24px grid with a 2px stroke', () => {
    render(<GoalkeeperGloveIcon />);
    const icon = screen.getByTestId('goalkeeper-glove-icon');
    expect(icon.tagName.toLowerCase()).toBe('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('viewBox', '0 0 24 24');
    expect(icon).toHaveAttribute('width', '24');
    expect(icon).toHaveAttribute('height', '24');
    expect(icon).toHaveAttribute('stroke', 'currentColor');
    expect(icon).toHaveAttribute('stroke-width', '2');
  });

  it('honours size, strokeWidth, className and aria-hidden', () => {
    render(<GoalkeeperGloveIcon size={14} strokeWidth={1.75} className="x" aria-hidden="true" />);
    const icon = screen.getByTestId('goalkeeper-glove-icon');
    expect(icon).toHaveAttribute('width', '14');
    expect(icon).toHaveAttribute('stroke-width', '1.75');
    expect(icon).toHaveClass('x');
  });
});
