import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as accountHook from '../../hooks/useAccount';
import * as flagHook from '../../hooks/useFlag';
import type { Account } from '../../hooks/useAccount';
import { AccountMenu } from './AccountMenu';
import css from './AccountMenu.module.css?raw';

vi.mock('../../hooks/useAccount');
vi.mock('../../hooks/useFlag');

const mockNavigate = vi.fn();

vi.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }));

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

const ana = { id: 'u1', name: 'Ana Souza' };

beforeEach(() => {
  vi.resetAllMocks();
  setAccount();
  vi.mocked(flagHook.useFlag).mockReturnValue(false);
});

describe('AccountMenu', () => {
  it('draws nothing while the account is not visible', () => {
    setAccount({ visible: false });
    const { container } = render(<AccountMenu />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers a sign-in link to the API when anonymous', () => {
    render(<AccountMenu />);
    const link = screen.getByRole('link', { name: 'Entrar com Google' });
    expect(link).toHaveAttribute('href', '/api/v1/auth/start');
    expect(link).toHaveTextContent('Entrar');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the signed-in name on a closed trigger', () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const trigger = screen.getByRole('button', { name: 'Conta de Ana Souza' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('A');
    expect(trigger).toHaveTextContent('Ana Souza');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('falls back to a question mark for a blank name', () => {
    setAccount({ user: { id: 'u1', name: '   ' } });
    render(<AccountMenu />);
    expect(screen.getByRole('button', { name: /Conta de/ })).toHaveTextContent('?');
  });

  it('opens the menu, says who is connected and focuses "Sair"', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    expect(screen.getByRole('button', { name: 'Conta de Ana Souza' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(screen.getByRole('menu', { name: 'Conta' })).toHaveTextContent(
      'Conectado como Ana Souza'
    );
    expect(screen.getByRole('menuitem', { name: 'Sair' })).toHaveFocus();
  });

  it('signs out, closes and returns focus to the trigger', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    await user.click(screen.getByRole('menuitem', { name: 'Sair' }));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conta de Ana Souza' })).toHaveFocus();
  });

  it('disables "Sair" while signing out', async () => {
    setAccount({ user: ana, isSigningOut: true });
    render(<AccountMenu />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    expect(screen.getByRole('menuitem', { name: 'Sair' })).toBeDisabled();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conta de Ana Souza' })).toHaveFocus();
  });

  it('closes when Tab leaves the menu', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    await user.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('ignores other keys while open', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    await user.keyboard('a');
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('closes when the pointer goes down outside, and stays open for a click inside', async () => {
    setAccount({ user: ana });
    render(
      <>
        <AccountMenu />
        <p>outside</p>
      </>
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
    await user.click(screen.getByText('Conectado como Ana Souza'));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await user.click(screen.getByText('outside'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('toggles closed when the trigger is pressed again', async () => {
    setAccount({ user: ana });
    render(<AccountMenu />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Conta de Ana Souza' });
    await user.click(trigger);
    await user.click(trigger);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('is styled with the home palette and the touch size', () => {
    expect(css).toMatch(/[.]trigger,[^{]*[{][^}]*min-height: var[(]--size-touch[)]/);
    expect(css).toMatch(/[.]menu [{][^}]*background-color: var[(]--color-home-card[)]/);
    expect(css).toMatch(/[.]name [{][^}]*text-overflow: ellipsis/);
  });

  describe('Minhas ligas', () => {
    const openMenu = async () => {
      setAccount({ user: ana });
      render(<AccountMenu />);
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: 'Conta de Ana Souza' }));
      return user;
    };

    it('is absent while flag league is off', async () => {
      await openMenu();
      expect(flagHook.useFlag).toHaveBeenCalledWith('league');
      expect(screen.queryByRole('menuitem', { name: 'Minhas ligas' })).not.toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: 'Sair' })).toHaveFocus();
    });

    it('is listed above "Sair" and takes the focus first when the flag is on', async () => {
      vi.mocked(flagHook.useFlag).mockReturnValue(true);
      const user = await openMenu();
      const items = screen.getAllByRole('menuitem');
      expect(items.map((item) => item.getAttribute('aria-label') ?? item.textContent)).toEqual([
        'Minhas ligas',
        'Sair',
      ]);
      expect(items[0]).toHaveFocus();
      await user.tab();
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('opens the league list and closes the menu', async () => {
      vi.mocked(flagHook.useFlag).mockReturnValue(true);
      const user = await openMenu();
      await user.click(screen.getByRole('menuitem', { name: 'Minhas ligas' }));
      expect(mockNavigate).toHaveBeenCalledWith('/leagues');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(signOut).not.toHaveBeenCalled();
    });

    it('opens the league list with the keyboard', async () => {
      vi.mocked(flagHook.useFlag).mockReturnValue(true);
      const user = await openMenu();
      await user.keyboard('{Enter}');
      expect(mockNavigate).toHaveBeenCalledWith('/leagues');
    });
  });
});
