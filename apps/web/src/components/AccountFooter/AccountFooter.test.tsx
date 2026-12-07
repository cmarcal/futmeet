import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as accountHook from '../../hooks/useAccount';
import type { Account } from '../../hooks/useAccount';
import { AccountFooter } from './AccountFooter';
import css from './AccountFooter.module.css?raw';

vi.mock('../../hooks/useAccount');

const signOut = vi.fn();

const setAccount = (overrides: Partial<Account> = {}) =>
  vi.mocked(accountHook.useAccount).mockReturnValue({
    visible: true,
    user: null,
    signInHref: '/api/v1/auth/start',
    signOut,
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

  it('says who is connected and signs out when signed in', async () => {
    setAccount({ user: { id: 'u1', name: 'Ana Souza' } });
    render(<AccountFooter />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Conectado como Ana Souza');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sair' }));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('disables "Sair" while signing out', () => {
    setAccount({ user: { id: 'u1', name: 'Ana Souza' }, isSigningOut: true });
    render(<AccountFooter />);
    expect(screen.getByRole('button', { name: 'Sair' })).toBeDisabled();
  });

  it('is styled with the home palette and the touch size', () => {
    expect(css).toMatch(
      /[.]footer [{][^}]*border-top: 1px solid var[(]--color-home-card-border[)]/
    );
    expect(css).toMatch(/[.]link [{][^}]*min-height: var[(]--size-touch[)]/);
    expect(css).toMatch(/[.]link [{][^}]*color: var[(]--color-home-text-muted[)]/);
  });
});
