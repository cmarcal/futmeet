import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { GoalkeeperList } from './GoalkeeperList';

describe('GoalkeeperList accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <GoalkeeperList
        goalkeepers={[
          { id: 'a', name: 'Ana', priority: false, timestamp: new Date(0), role: 'goalkeeper' },
        ]}
      />
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
