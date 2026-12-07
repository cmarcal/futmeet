import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import * as accountHook from '../../hooks/useAccount';
import type { Account } from '../../hooks/useAccount';
import { AccountFooter } from './AccountFooter';
import css from './AccountFooter.module.css?raw';

vi.mock('../../hooks/useAccount');

const setAccount = (overrides: Partial<Account> = {}) =>
  vi.mocked(accountHook.useAccount).mockReturnValue({
    visible: true,
    user: null,
    signInHref: '/api/v1/auth/start',
    signOut: vi.fn(),
    isSigningOut: false,
    ...overrides,
  });

beforeEach(() => {
  vi.resetAllMocks();
  setAccount();
});

describe('AccountFooter', () => {
  it('draws nothing while the account is not visible', () => {
    setAccount({ visible: false });
    const { container } = render(<AccountFooter />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers a sign-in link and says it is optional when anonymous', () => {
    render(<AccountFooter />);
    const link = screen.getByRole('link', { name: 'Entrar com Google' });
    expect(link).toHaveAttribute('href', '/api/v1/auth/start');
    expect(screen.getByRole('contentinfo')).toHaveTextContent(
      'Opcional: com o link da sala, qualquer pessoa participa sem conta.'
    );
  });

  it('draws nothing once signed in, because the header shows the account', () => {
    setAccount({ user: { id: 'u1', name: 'Ana Souza' } });
    const { container } = render(<AccountFooter />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is styled with the home palette and the touch size', () => {
    expect(css).toMatch(
      /[.]footer [{][^}]*border-top: 1px solid var[(]--color-home-card-border[)]/
    );
    expect(css).toMatch(/[.]link [{][^}]*min-height: var[(]--size-touch[)]/);
    expect(css).toMatch(/[.]link [{][^}]*color: var[(]--color-home-text-muted[)]/);
  });
});
