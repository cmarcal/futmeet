import { useAccount } from '../../hooks/useAccount';
import styles from './AccountFooter.module.css';

/**
 * Home footer: an optional sign-in link under "Como funciona". It exists only for anonymous
 * visitors; once signed in, the header control is the only place that shows the account.
 */
export const AccountFooter = () => {
  const { visible, user, signInHref } = useAccount();

  if (!visible || user) return null;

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
};
