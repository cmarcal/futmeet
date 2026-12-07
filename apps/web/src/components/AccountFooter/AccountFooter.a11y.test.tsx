import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import * as accountHook from '../../hooks/useAccount';
import { AccountFooter } from './AccountFooter';

vi.mock('../../hooks/useAccount');

const setAccount = () =>
  vi.mocked(accountHook.useAccount).mockReturnValue({
    visible: true,
    user: null,
    signInHref: '/api/v1/auth/start',
    signOut: vi.fn(),
    isSigningOut: false,
  });

describe('AccountFooter accessibility', () => {
  it('should have no violations when anonymous', async () => {
    setAccount();
    const { container } = render(<AccountFooter />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
