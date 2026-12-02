import { Copy, Share2 } from 'lucide-react';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { useToast } from '../Toast';
import { copyText } from '../../utils/clipboard';
import { buildWhatsAppUrl } from '../../utils/shareResult';
import styles from './ShareBar.module.css';

export interface ShareBarProps {
  text: string;
}

export const ShareBar = ({ text }: ShareBarProps) => {
  const { showToast } = useToast();

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    const copied = await copyText(text);
    showToast({ message: copied ? 'Resultado copiado' : 'Não foi possível copiar o resultado' });
  };

  const handleShare = async () => {
    try {
      await navigator.share({ text });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      await handleCopy();
    }
  };

  return (
    <div className={styles.bar} role="group" aria-labelledby="share-result-label">
      <p id="share-result-label" className={styles.srOnly}>
        Compartilhar resultado
      </p>
      <div className={styles.actions}>
        {canShare && (
          <button
            type="button"
            className={`${styles.action} ${styles.share}`}
            onClick={handleShare}
            tabIndex={0}
            aria-label="Compartilhar resultado"
          >
            <Share2 size={18} className={styles.icon} aria-hidden="true" />
            <span>Compartilhar</span>
          </button>
        )}
        <button
          type="button"
          className={`${styles.action} ${styles.copy}`}
          onClick={handleCopy}
          disabled={!text}
          aria-label="Copiar resultado como texto"
        >
          <Copy size={18} className={styles.icon} aria-hidden="true" />
          <span>Copiar texto</span>
        </button>
        <a
          className={`${styles.action} ${styles.whatsapp}`}
          href={buildWhatsAppUrl(text)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Enviar resultado pelo WhatsApp"
          tabIndex={0}
        >
          <WhatsAppIcon size={18} className={styles.icon} />
          <span>WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
