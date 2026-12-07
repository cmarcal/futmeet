import { useAccount } from '../../hooks/useAccount';
import styles from './AccountFooter.module.css';

/** Home footer: an optional sign-in link under "Como funciona", or who is signed in. */
export const AccountFooter = () => {
  const { visible, user, signInHref, signOut, isSigningOut } = useAccount();

  if (!visible) return null;

  if (!user) {
    return (
      <footer className={styles.footer}>
        <a className={styles.link} href={signInHref} aria-label="Entrar com Google" tabIndex={0}>
          Entrar com Google
        </a>
        <p className={styles.note}>
          Opcional: com o link da sala, qualquer pessoa participa sem conta.
        </p>
      </footer>
    );
  }

  return (
    <footer className={styles.footer}>
      <p className={styles.status}>
        <span>Conectado como {user.name}</span>
        <span aria-hidden="true">&middot;</span>
        <button
          type="button"
          className={styles.link}
          aria-label="Sair"
          disabled={isSigningOut}
          tabIndex={0}
          onClick={signOut}
        >
          Sair
        </button>
      </p>
    </footer>
  );
};
