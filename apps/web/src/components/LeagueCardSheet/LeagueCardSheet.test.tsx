import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as clipboard from '../../utils/clipboard';
import { LeagueCardSheet } from './LeagueCardSheet';
import type { CardData } from '../../utils/leagueCard';

vi.mock('../../utils/clipboard');

const card: CardData = {
  leagueName: 'Pelada de quinta',
  roundNumber: 12,
  date: '10/12/2026',
  winners: [{ name: 'Diego', valueTenths: 90, goals: 3, assists: 0 }],
};

const drawn: string[] = [];
const images: unknown[] = [];

const fakeContext = {
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 0,
  font: '',
  textAlign: 'start',
  textBaseline: 'alphabetic',
  save: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  clip: vi.fn(),
  fill: vi.fn(),
  stroke: vi.fn(),
  fillRect: vi.fn(),
  fillText: (value: string) => drawn.push(value),
  drawImage: (image: unknown) => images.push(image),
  measureText: (value: string) => ({ width: value.length * 10 }),
  createLinearGradient: () => ({ addColorStop: vi.fn() }),
};

class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  naturalWidth = 800;
  naturalHeight = 600;
  set src(value: string) {
    queueMicrotask(() => (value.includes('bad') ? this.onerror?.() : this.onload?.()));
  }
}

let toBlobResult: Blob | null;
const createObjectURL = vi.fn((object: Blob | File) => `blob:${(object as File).name ?? 'png'}`);
const revokeObjectURL = vi.fn();
const downloads: string[] = [];

const setup = (props: Partial<React.ComponentProps<typeof LeagueCardSheet>> = {}) => {
  const onClose = vi.fn();
  const view = render(<LeagueCardSheet open card={card} onClose={onClose} {...props} />);
  return { onClose, ...view };
};

beforeEach(() => {
  drawn.length = 0;
  images.length = 0;
  downloads.length = 0;
  toBlobResult = new Blob(['png'], { type: 'image/png' });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    fakeContext as unknown as CanvasRenderingContext2D
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) =>
    callback(toBlobResult)
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    downloads.push(this.download);
  });
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
});

const pickPhoto = async (name = 'diego.jpg') => {
  const user = userEvent.setup();
  const input = screen.getByLabelText('Foto do craque');
  await user.upload(input, new File(['x'], name, { type: 'image/jpeg' }));
  return user;
};

describe('LeagueCardSheet', () => {
  it('renders nothing when closed or without a card', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    setup({ card: null });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says the photo stays on the device and describes the card for a screen reader', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Craque da semana' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(/A foto fica só neste aparelho/);
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Craque da semana, rodada 12 da Pelada de quinta: Diego, nota 9,0, 3 gols · 0 assist..'
    );
  });

  it('draws the card on open, at the Instagram portrait size', () => {
    setup();
    expect(drawn).toContain('Diego');
    expect(drawn).toContain('9,0');
    const canvas = screen.getByRole('img') as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([1080, 1350]);
  });

  it('opens the camera input from Tirar foto, rear camera, images only', async () => {
    const user = userEvent.setup();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click');
    setup();
    const input = screen.getByLabelText('Foto do craque');
    expect(input).toHaveAttribute('accept', 'image/*');
    expect(input).toHaveAttribute('capture', 'environment');
    await user.click(screen.getByRole('button', { name: 'Tirar foto' }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('draws the picked photo, offers another one, and never sends it anywhere', async () => {
    setup();
    await pickPhoto();
    expect(await screen.findByRole('button', { name: 'Tirar outra foto' })).toBeVisible();
    await waitFor(() => expect(images.length).toBeGreaterThan(0));
    expect(images[images.length - 1]).toBeInstanceOf(FakeImage);
    expect(fetch).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:diego.jpg');
  });

  it('says so when the photo cannot be opened and keeps the card without it', async () => {
    setup();
    await pickPhoto('bad.jpg');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir essa foto. Tente outra.'
    );
    expect(screen.getByRole('button', { name: 'Tirar foto' })).toBeVisible();
    expect(images).toEqual([]);
  });

  it('shares the card as a png file through the share sheet when the device can', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Compartilhar card' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const { files } = share.mock.calls[0]![0] as { files: File[] };
    expect(files[0]).toMatchObject({
      name: 'craque-da-semana-rodada-12.png',
      type: 'image/png',
    });
    expect(downloads).toEqual([]);
  });

  it('ignores a cancelled share and reports any other share failure', async () => {
    const share = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'))
      .mockRejectedValueOnce(new Error('boom'));
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Compartilhar card' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Compartilhar card' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível compartilhar. Use Baixar imagem.'
    );
  });

  it('downloads the file when the device cannot share files', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Compartilhar card' }));
    await waitFor(() => expect(downloads).toEqual(['craque-da-semana-rodada-12.png']));
    expect(revokeObjectURL).toHaveBeenCalled();
  });

  it('downloads with Baixar imagem', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Baixar imagem' }));
    await waitFor(() => expect(downloads).toEqual(['craque-da-semana-rodada-12.png']));
  });

  it('says so when the image cannot be generated', async () => {
    toBlobResult = null;
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: 'Baixar imagem' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível gerar a imagem.');
    await user.click(screen.getByRole('button', { name: 'Compartilhar card' }));
    expect(downloads).toEqual([]);
  });

  it('shows the actions as icon-only round buttons in one row', () => {
    setup();
    const row = screen.getByRole('button', { name: 'Fechar' }).parentElement as HTMLElement;
    const buttons = within(row).getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(4);
    buttons.forEach((button) => {
      expect(button.querySelector('svg')).toBeInTheDocument();
      expect(button).toHaveTextContent('');
    });
  });

  it('closes with Fechar and with Escape, and focuses the first action on open', async () => {
    const user = userEvent.setup();
    const { onClose } = setup();
    expect(screen.getByRole('button', { name: 'Tirar foto' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps focus inside the sheet when tabbing past the ends', async () => {
    const user = userEvent.setup();
    setup();
    const first = screen.getByRole('button', { name: 'Tirar foto' });
    const last = screen.getByRole('button', { name: 'Fechar' });
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
    await user.tab();
    expect(first).toHaveFocus();
  });

  it('closes when the scrim is clicked', async () => {
    const user = userEvent.setup();
    const { onClose, container } = setup();
    const scrim = container.ownerDocument.querySelector('[aria-hidden="true"][class*="scrim"]');
    await user.click(scrim as Element);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('league link for an Instagram link sticker', () => {
    const shareUrl = 'https://futmeet.com/shared/tok';

    it('offers no copy button while the league has no read-only link', () => {
      setup();
      expect(screen.queryByRole('button', { name: 'Copiar link da liga' })).not.toBeInTheDocument();
    });

    it('copies the league link and says where to paste it', async () => {
      vi.mocked(clipboard.copyText).mockResolvedValue(true);
      const user = userEvent.setup();
      setup({ shareUrl });
      await user.click(screen.getByRole('button', { name: 'Copiar link da liga' }));
      expect(clipboard.copyText).toHaveBeenCalledWith(shareUrl);
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Link da liga copiado. No story, toque em figurinhas, escolha Link e cole.'
      );
    });

    it('says so when the link could not be copied', async () => {
      vi.mocked(clipboard.copyText).mockResolvedValue(false);
      const user = userEvent.setup();
      setup({ shareUrl });
      await user.click(screen.getByRole('button', { name: 'Copiar link da liga' }));
      expect(await screen.findByRole('status')).toHaveTextContent(
        'Não foi possível copiar o link.'
      );
    });
  });
});
