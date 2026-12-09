import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import * as accountHook from '../../hooks/useAccount';
import { AccountMenu } from './AccountMenu';

vi.mock('../../hooks/useAccount');
vi.mock('../../hooks/useFlag', () => ({ useFlag: () => true }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));

const setAccount = (user: { id: string; name: string } | null) =>
  vi.mocked(accountHook.useAccount).mockReturnValue({
    visible: true,
    user,
    signInHref: '/api/v1/auth/start',
    signOut: vi.fn(),
    isSigningOut: false,
  });

describe('AccountMenu accessibility', () => {
  it('should have no violations when anonymous', async () => {
    setAccount(null);
    const { container } = render(<AccountMenu />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations when signed in and closed', async () => {
    setAccount({ id: 'u1', name: 'Ana Souza' });
    const { container } = render(<AccountMenu />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations when the menu is open', async () => {
    setAccount({ id: 'u1', name: 'Ana Souza' });
    const { container } = render(<AccountMenu />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
