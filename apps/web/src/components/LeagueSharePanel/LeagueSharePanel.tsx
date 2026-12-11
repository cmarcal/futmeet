import { useState } from 'react';
import { Copy, Link2, Link2Off } from 'lucide-react';
import { Button } from '../Button';
import { Input } from '../Input';
import { copyText } from '../../utils/clipboard';
import { getApiErrorMessage } from '../../utils/apiErrors';
import {
  useDisableLeagueShare,
  useEnableLeagueShare,
  useLeagueShare,
} from '../../hooks/api/leagueHooks';
// The section, hint and error classes come from the leagues page, so every league page shares one chunk.
import shell from '../../pages/Leagues/LeaguesPage.module.css';

export interface LeagueSharePanelProps {
  leagueId: string;
}

export const sharedLeagueUrl = (token: string): string =>
  `${window.location.origin}/shared/${token}`;

/** Where the owner turns the read-only stats link on and off and copies it. */
export const LeagueSharePanel = ({ leagueId }: LeagueSharePanelProps) => {
  const share = useLeagueShare(leagueId);
  const enable = useEnableLeagueShare(leagueId);
  const disable = useDisableLeagueShare(leagueId);
  const [copied, setCopied] = useState<'done' | 'failed' | null>(null);

  const token = share.data?.token ?? null;
  const pending = enable.isPending || disable.isPending;
  const error = share.error ?? enable.error ?? disable.error;

  const handleEnable = () => {
    setCopied(null);
    enable.mutate();
  };

  const handleDisable = () => {
    setCopied(null);
    disable.mutate();
  };

  const handleCopy = async () => {
    if (!token) return;
    setCopied((await copyText(sharedLeagueUrl(token))) ? 'done' : 'failed');
  };

  return (
    <section className={shell.panel} aria-labelledby="league-share-title">
      <h2 id="league-share-title" className={shell.panelTitle}>
        Link para os jogadores
      </h2>
      <div className={shell.list}>
        <p className={shell.hint}>
          Quem tiver o link vê só as notas e as estatísticas, sem entrar na conta. Você pode
          desativar quando quiser.
        </p>
        {token ? (
          <>
            <Input
              readOnly
              aria-label="Link somente leitura"
              value={sharedLeagueUrl(token)}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button
              variant="primary"
              size="compact"
              onClick={handleCopy}
              aria-label="Copiar link"
              disabled={pending}
            >
              <Copy size={18} aria-hidden="true" />
              Copiar link
            </Button>
            <Button
              variant="secondary"
              size="compact"
              onClick={handleDisable}
              aria-label="Desativar link"
              disabled={pending}
            >
              <Link2Off size={18} aria-hidden="true" />
              {disable.isPending ? 'Desativando...' : 'Desativar link'}
            </Button>
            <p className={shell.hint} role="status">
              {copied === 'done' && 'Link copiado.'}
              {copied === 'failed' && 'Não foi possível copiar. Selecione o link e copie.'}
              {copied === null &&
                'Ao desativar, este link para de funcionar. Ativar de novo cria outro.'}
            </p>
          </>
        ) : (
          <Button
            variant="primary"
            size="compact"
            onClick={handleEnable}
            aria-label="Criar link"
            disabled={pending || share.isPending}
          >
            <Link2 size={18} aria-hidden="true" />
            {enable.isPending ? 'Criando...' : 'Criar link'}
          </Button>
        )}
      </div>
      {error && (
        <p className={shell.error} role="alert">
          {getApiErrorMessage(error)}
        </p>
      )}
    </section>
  );
};
