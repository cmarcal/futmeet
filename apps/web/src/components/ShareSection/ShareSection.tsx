import { Link2 } from 'lucide-react';
import { Button } from '../Button';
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
      <p className={styles.hint}>Envie o link para o grupo.</p>
      <div className={styles.buttons}>
        <Button
          variant="primary"
          onClick={handleCopy}
          size="compact"
          className={styles.button}
          aria-label="Copiar link da sala"
        >
          <Link2 size={16} aria-hidden="true" />
          <span>Copiar link</span>
        </Button>
        <Button
          variant="secondary"
          onClick={onShareWhatsApp}
          size="compact"
          className={styles.button}
          aria-label="Compartilhar sala de espera via WhatsApp"
        >
          <WhatsAppIcon size={16} />
          <span>WhatsApp</span>
        </Button>
      </div>
    </section>
  );
};
