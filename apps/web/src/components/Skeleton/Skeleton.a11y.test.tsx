import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Skeleton } from './Skeleton';

describe('Skeleton accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <div>
        <Skeleton />
        <Skeleton variant="card" />
        <Skeleton variant="circle" />
      </div>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
