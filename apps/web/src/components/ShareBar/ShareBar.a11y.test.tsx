import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ShareBar } from './ShareBar';
import { ToastProvider } from '../Toast';

describe('ShareBar accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <ToastProvider>
        <ShareBar text="*Time 1* (1)" />
      </ToastProvider>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
