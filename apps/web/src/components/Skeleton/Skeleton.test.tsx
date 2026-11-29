import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { Skeleton } from './Skeleton';

describe('Skeleton', () => {
  it('renders a decorative placeholder hidden from assistive tech', () => {
    const { container } = render(<Skeleton />);
    const el = container.firstElementChild as HTMLElement;
    expect(el).toHaveAttribute('aria-hidden', 'true');
  });

  it('applies the shape variant class', () => {
    const { container } = render(<Skeleton variant="circle" />);
    expect((container.firstElementChild as HTMLElement).className).toMatch(/circle/);
  });

  it('defaults to the text variant and accepts a className', () => {
    const { container } = render(<Skeleton className="extra" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.className).toMatch(/text/);
    expect(el).toHaveClass('extra');
  });
});
