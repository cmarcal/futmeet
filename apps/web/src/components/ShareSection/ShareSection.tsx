import { Link2 } from 'lucide-react';
import { WhatsAppIcon } from '../WhatsAppIcon';
import { useToast } from '../Toast';
import { copyText } from '../../utils/copyText';
import styles from './ShareSection.module.css';

export interface ShareSectionProps {
  onShareWhatsApp: () => void;
}

export const ShareSection = ({ onShareWhatsApp }: ShareSectionProps) => {
  const { showToast } = useToast();

  const handleCopy = async () => {
    const copied = await copyText(globalThis.location.href);
    showToast({ message: copied ? 'Link copiado' : 'Não foi possível copiar o link' });
  };

  return (
    <section className={styles.section} aria-label="Compartilhar sala">
      <span className={styles.label}>Convidar:</span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          onClick={handleCopy}
          aria-label="Copiar link da sala"
        >
          <Link2 size={16} aria-hidden="true" />
          <span>Copiar</span>
        </button>
        <span className={styles.divider} aria-hidden="true" />
        <button
          type="button"
          className={styles.action}
          onClick={onShareWhatsApp}
          aria-label="Compartilhar sala de espera via WhatsApp"
        >
          <WhatsAppIcon size={16} />
          <span>WhatsApp</span>
        </button>
      </div>
    </section>
  );
};
