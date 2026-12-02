import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ToastProvider } from '../Toast';
import { ShareSection } from './ShareSection';

describe('ShareSection accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <ToastProvider>
        <ShareSection getShareText={() => 'texto'} onShareWhatsApp={vi.fn()} />
      </ToastProvider>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
