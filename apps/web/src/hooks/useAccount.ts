import { signInUrl } from '../api/auth';
import type { AuthUser } from '../api/auth';
import { useLogout, useMeQuery } from './api/authHooks';
import { useFlag } from './useFlag';

export interface Account {
  /** False while the flag is off, while loading and when /me failed: draw nothing then. */
  visible: boolean;
  user: AuthUser | null;
  signInHref: string;
  signOut: () => void;
  isSigningOut: boolean;
}

/** What the sign-in controls need. Both places on Home read the same cached answer. */
export const useAccount = (): Account => {
  const enabled = useFlag('auth');
  const me = useMeQuery(enabled);
  const logout = useLogout();

  return {
    visible: enabled && me.isSuccess,
    user: me.data ?? null,
    signInHref: signInUrl(),
    signOut: () => logout.mutate(),
    isSigningOut: logout.isPending,
  };
};
