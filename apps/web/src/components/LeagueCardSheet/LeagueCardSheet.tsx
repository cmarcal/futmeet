import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import { Camera, Download, Link2 } from 'lucide-react';
import { Button } from '../Button';
import { copyText } from '../../utils/clipboard';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  describeCard,
  drawCard,
  readCardColors,
  type CardData,
  type CardPhoto,
} from '../../utils/leagueCard';
// The sheet shell is the sign-in sheet's, so every league sheet shares one CSS chunk.
import sheet from '../LeagueSignInSheet/LeagueSignInSheet.module.css';

export interface LeagueCardSheetProps {
  open: boolean;
  card: CardData | null;
  /** The league's read-only stats link, when the owner turned it on. It can go in an Instagram link sticker. */
  shareUrl?: string | null;
  onClose: () => void;
}

// The file input is hidden and opened by a button, so the buttons are the only stops.
const FOCUSABLE = 'button:not([disabled])';

const fileName = (card: CardData): string => `craque-da-semana-rodada-${card.roundNumber}.png`;

const toBlob = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

/** Loads a picked file into an image in memory. The file never leaves the browser. */
const loadPhoto = (file: File): Promise<CardPhoto | null> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ image, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    image.src = url;
  });

const CardSheetContent = ({
  card,
  shareUrl,
  onClose,
}: {
  card: CardData;
  shareUrl: string | null;
  onClose: () => void;
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<CardPhoto | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => opener?.focus();
  }, []);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) drawCard(ctx, card, photo, readCardColors(getComputedStyle(document.documentElement)));
  }, [card, photo]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = items?.[0];
    const last = items?.[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleTakePhoto = () => fileRef.current?.click();

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const loaded = await loadPhoto(file);
    if (!loaded) {
      setMessage('Não foi possível abrir essa foto. Tente outra.');
      return;
    }
    setMessage(null);
    setPhoto(loaded);
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await toBlob(canvas);
    if (!blob) {
      setMessage('Não foi possível gerar a imagem.');
      return;
    }
    const file = new File([blob], fileName(card), { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Craque da semana' });
        setMessage(null);
      } catch (error) {
        // Closing the share sheet is not an error.
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setMessage('Não foi possível compartilhar. Use Baixar imagem.');
        }
      }
      return;
    }
    handleDownloadBlob(blob);
  };

  const handleDownloadBlob = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName(card);
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    setNotice(
      (await copyText(shareUrl))
        ? 'Link da liga copiado. No story, toque em figurinhas, escolha Link e cole.'
        : 'Não foi possível copiar o link.'
    );
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    const blob = canvas ? await toBlob(canvas) : null;
    if (!blob) {
      setMessage('Não foi possível gerar a imagem.');
      return;
    }
    handleDownloadBlob(blob);
  };

  return (
    <div className={sheet.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={sheet.scrim} aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        className={sheet.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="league-card-title"
        aria-describedby="league-card-description"
      >
        <div className={sheet.handle} aria-hidden="true" />
        <h2 id="league-card-title" className={sheet.title}>
          Craque da semana
        </h2>
        <p id="league-card-description" className={sheet.description}>
          Tire uma foto e compartilhe o card no Instagram. A foto fica só neste aparelho: não é
          enviada nem salva.
        </p>
        <canvas
          ref={canvasRef}
          className={sheet.preview}
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          role="img"
          aria-label={describeCard(card)}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label="Foto do craque"
          onChange={handlePhotoChange}
        />
        {message && (
          <p className={sheet.description} role="alert">
            {message}
          </p>
        )}
        {notice && (
          <p className={sheet.description} role="status">
            {notice}
          </p>
        )}
        <div className={sheet.actions}>
          <Button
            variant="primary"
            size="medium"
            className={sheet.button}
            onClick={handleTakePhoto}
            aria-label={photo ? 'Tirar outra foto' : 'Tirar foto'}
          >
            <Camera size={18} aria-hidden="true" />
            {photo ? 'Tirar outra foto' : 'Tirar foto'}
          </Button>
          <Button
            variant="secondary"
            size="medium"
            className={sheet.button}
            onClick={handleShare}
            aria-label="Compartilhar card"
          >
            Compartilhar
          </Button>
          {shareUrl && (
            <Button
              variant="secondary"
              size="medium"
              className={sheet.button}
              onClick={handleCopyLink}
              aria-label="Copiar link da liga"
            >
              <Link2 size={18} aria-hidden="true" />
              Copiar link da liga
            </Button>
          )}
          <Button
            variant="secondary"
            size="medium"
            className={sheet.button}
            onClick={handleDownload}
            aria-label="Baixar imagem"
          >
            <Download size={18} aria-hidden="true" />
            Baixar imagem
          </Button>
          <Button
            variant="secondary"
            size="medium"
            className={sheet.button}
            onClick={onClose}
            aria-label="Fechar"
          >
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
};

/** Bottom sheet with the player-of-the-week card: a camera photo, a live preview, share or download. */
export const LeagueCardSheet = ({ open, card, shareUrl = null, onClose }: LeagueCardSheetProps) => {
  if (!open || !card) return null;
  return <CardSheetContent card={card} shareUrl={shareUrl} onClose={onClose} />;
};
