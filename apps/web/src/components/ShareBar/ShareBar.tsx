import { Copy } from 'lucide-react';
import { Button } from '../Button';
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

  const handleCopy = async () => {
    const copied = await copyText(text);
    showToast({ message: copied ? 'Resultado copiado' : 'Não foi possível copiar o resultado' });
  };

  return (
    <div className={styles.bar} role="group" aria-labelledby="share-result-label">
      <p id="share-result-label" className={styles.label}>
        Compartilhar resultado
      </p>
      <div className={styles.actions}>
        <Button
          variant="secondary"
          size="compact"
          className={styles.action}
          onClick={handleCopy}
          disabled={!text}
          aria-label="Copiar resultado como texto"
        >
          <Copy size={16} className={styles.icon} aria-hidden="true" />
          <span>Copiar texto</span>
        </Button>
        <a
          className={`${styles.action} ${styles.whatsapp}`}
          href={buildWhatsAppUrl(text)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Enviar resultado pelo WhatsApp"
          tabIndex={0}
        >
          <WhatsAppIcon size={16} className={styles.icon} />
          <span>WhatsApp</span>
        </a>
      </div>
    </div>
  );
};
