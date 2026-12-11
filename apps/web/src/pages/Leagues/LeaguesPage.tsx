import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, ChevronDown, ChevronRight, House, Plus, Users, X } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { PlayerInput } from '../../components/PlayerInput';
import { Alert } from '../../components/Alert';
import { Skeleton } from '../../components/Skeleton';
import { PageNotFound } from '../../components/PageNotFound';
import { useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useCreateLeague, useLeagues } from '../../hooks/api/leagueHooks';
import {
  LEAGUE_NAME_MAX,
  EMPTY_LEAGUE_FORM,
  LEAGUE_PLAYERS_MAX,
  checkNewLeaguePlayer,
  formToLeagueDetails,
  leagueFormResolver,
  type LeagueFormValues,
} from '../../schemas/leagueSchemas';
import { ApiError } from '../../api/client';
import { getApiErrorMessage } from '../../utils/apiErrors';
import styles from './LeaguesPage.module.css';

const DUPLICATE_MESSAGE =
  'Já existe um jogador com esse nome. Use um sobrenome ou inicial para diferenciar.';
const VALIDATION_MESSAGE = 'Verifique o nome da liga e os nomes dos jogadores.';

const getCreateErrorMessage = (error: Error): string => {
  if (error instanceof ApiError && error.code === 'LEAGUE_PLAYER_NAME_TAKEN') {
    return DUPLICATE_MESSAGE;
  }
  if (error instanceof ApiError && error.code === 'VALIDATION_ERROR') return VALIDATION_MESSAGE;
  return getApiErrorMessage(error);
};

const playersLabel = (count: number) => `${count} ${count === 1 ? 'jogador' : 'jogadores'}`;

const cardMeta = (count: number, placeName: string | null) =>
  placeName ? `${playersLabel(count)} · ${placeName}` : playersLabel(count);

/** The two list rows shown while the leagues load. */
const ListSkeleton = () => (
  <div className={styles.list} role="status" aria-busy="true">
    <span className={styles.srOnly}>Carregando</span>
    {[0, 1].map((row) => (
      <Skeleton key={row} variant="card" />
    ))}
  </div>
);

/** The page structure (pitch surface, navigation, title), so it stays put while the data loads. */
const LeaguesFrame = ({ children }: { children: ReactNode }) => {
  const navigate = useNavigate();
  const handleHome = () => navigate('/');

  return (
    <div className={styles.page} data-surface="pitch">
      <Layout width="narrow" className={styles.layout}>
        <div className={styles.container}>
          <nav className={styles.topBar} aria-label="Navegação">
            <Link to="/" className={styles.backLink} aria-label="Voltar para o início" tabIndex={0}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Início</span>
            </Link>
            <Button
              variant="secondary"
              size="compact"
              onClick={handleHome}
              className={styles.homeButton}
              aria-label="Página inicial"
            >
              <House size={16} aria-hidden="true" />
            </Button>
          </nav>

          <header className={styles.header}>
            <h1 className={styles.title}>Minhas ligas</h1>
            <p className={styles.subtitle}>Jogadores fixos e histórico do seu grupo</p>
          </header>

          {children}
        </div>
      </Layout>
    </div>
  );
};

/** The name of the league just deleted, read once from the navigation state and then cleared from it. */
const useDeletedNotice = (): string | null => {
  const location = useLocation();
  const navigate = useNavigate();
  const [deleted] = useState<string | null>(() => {
    const state = location.state as { deleted?: unknown } | null;
    return typeof state?.deleted === 'string' ? state.deleted : null;
  });

  useEffect(() => {
    if (deleted === null) return;
    navigate(location.pathname, { replace: true, state: null });
  }, [deleted, location.pathname, navigate]);

  return deleted;
};

const LeaguesContent = () => {
  const deletedName = useDeletedNotice();
  const leagues = useLeagues(true);
  const createLeague = useCreateLeague();
  const [created, setCreated] = useState(false);
  const [players, setPlayers] = useState<string[]>([]);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Until the owner opens or closes it, the form is open only for an owner with no league yet.
  const [formChoice, setFormChoice] = useState<boolean | null>(null);
  const formOpen = formChoice ?? leagues.data?.length === 0;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<LeagueFormValues>({
    resolver: leagueFormResolver,
    defaultValues: EMPTY_LEAGUE_FORM,
  });

  const handleRetry = () => {
    void leagues.refetch();
  };

  const handleCreate = (values: LeagueFormValues) => {
    setCreated(false);
    const details = formToLeagueDetails(values);
    createLeague.mutate(
      {
        name: values.name,
        ...(players.length > 0 && { players }),
        ...(details && { details }),
      },
      {
        onSuccess: () => {
          reset();
          setDetailsOpen(false);
          setPlayers([]);
          setPlayerError(null);
          setFormChoice(false);
          setCreated(true);
        },
      }
    );
  };

  const handleAddPlayer = (name: string) => {
    const reason = checkNewLeaguePlayer(name, players);
    setPlayerError(reason);
    if (reason) return;
    setPlayers((current) => [...current, name]);
  };

  const handleToggleDetails = () => setDetailsOpen((open) => !open);

  const handleToggleForm = () => setFormChoice(!formOpen);

  const handleRemovePlayer = (name: string) => {
    setPlayerError(null);
    setPlayers((current) => current.filter((other) => other !== name));
  };

  const renderList = () => {
    if (leagues.isPending) return <ListSkeleton />;
    if (leagues.error) {
      return (
        <Alert variant="error">
          <p className={styles.errorText}>{getApiErrorMessage(leagues.error)}</p>
          <Button variant="secondary" size="compact" onClick={handleRetry}>
            Tentar novamente
          </Button>
        </Alert>
      );
    }
    if (leagues.data.length === 0) {
      return <p className={styles.empty}>Você ainda não tem ligas.</p>;
    }
    return (
      <ul className={styles.list} aria-label="Minhas ligas">
        {leagues.data.map((league) => (
          <li key={league.id}>
            <Link
              to={`/leagues/${league.id}`}
              className={styles.card}
              aria-label={`${league.name}, ${cardMeta(league.playerCount, league.placeName)}`}
              tabIndex={0}
            >
              <span className={styles.cardIcon} aria-hidden="true">
                <Users size={20} />
              </span>
              <span className={styles.cardText} aria-hidden="true">
                <span className={styles.cardName}>{league.name}</span>
                <span className={styles.cardMeta}>
                  {cardMeta(league.playerCount, league.placeName)}
                </span>
              </span>
              <ChevronRight size={20} className={styles.chevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      {deletedName !== null && (
        <p className={styles.success} role="status">
          Liga &quot;{deletedName}&quot; excluída.
        </p>
      )}
      {created && (
        <p className={styles.success} role="status">
          Liga criada.
        </p>
      )}
      <Button
        variant="secondary"
        size="compact"
        onClick={handleToggleForm}
        className={styles.detailsToggle}
        aria-expanded={formOpen}
        aria-controls="new-league-panel"
        aria-label="Nova liga"
      >
        <Plus size={16} aria-hidden="true" />
        <span>Nova liga</span>
        <ChevronDown size={16} className={styles.toggleIcon} aria-hidden="true" />
      </Button>
      {formOpen && (
        <section id="new-league-panel" className={styles.panel} aria-labelledby="new-league-title">
          <h2 id="new-league-title" className={styles.panelTitle}>
            Nova liga
          </h2>
          <div className={styles.form}>
            {createLeague.error && (
              <Alert variant="error">{getCreateErrorMessage(createLeague.error)}</Alert>
            )}
            <form
              id="new-league-form"
              onSubmit={handleSubmit(handleCreate)}
              noValidate
              className={styles.field}
              aria-label="Nova liga"
            >
              <label htmlFor="league-name" className={styles.label}>
                Nome da liga
              </label>
              <Input
                id="league-name"
                maxLength={LEAGUE_NAME_MAX}
                placeholder="Pelada de quinta"
                autoComplete="off"
                error={!!errors.name}
                errorMessage={errors.name?.message}
                {...register('name')}
              />
            </form>
            <div className={styles.field}>
              <span id="league-players-label" className={styles.label}>
                Jogadores fixos ({players.length})
              </span>
              <PlayerInput
                onSubmit={handleAddPlayer}
                hideRole
                requiredMessage="Digite o nome do jogador."
                disabled={createLeague.isPending}
              />
              {playerError && (
                <span className={styles.error} role="alert">
                  {playerError}
                </span>
              )}
              {players.length > 0 && (
                <ul className={styles.players} aria-labelledby="league-players-label">
                  {players.map((name) => (
                    <li key={name.toLowerCase()} className={styles.player}>
                      <span className={styles.playerName}>{name}</span>
                      <button
                        type="button"
                        className={styles.remove}
                        aria-label={`Remover ${name}`}
                        tabIndex={0}
                        onClick={() => handleRemovePlayer(name)}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <span className={styles.hint}>
                Até {LEAGUE_PLAYERS_MAX} nomes. Sem e-mail, sem convite. Você pode editar depois.
              </span>
            </div>
            <Button
              variant="secondary"
              size="compact"
              onClick={handleToggleDetails}
              className={styles.detailsToggle}
              aria-expanded={detailsOpen}
              aria-controls="league-details-fields"
              aria-label="Detalhes da liga, opcional"
            >
              <span>Detalhes da liga</span>
              <span className={styles.optional}>opcional</span>
              <ChevronDown size={16} className={styles.toggleIcon} aria-hidden="true" />
            </Button>
            {detailsOpen && (
              <div id="league-details-fields" className={styles.form}>
                <div className={styles.row}>
                  <div className={styles.field}>
                    <label htmlFor="league-time" className={styles.label}>
                      Horário
                    </label>
                    <Input
                      id="league-time"
                      form="new-league-form"
                      autoComplete="off"
                      type="time"
                      error={!!errors.playTime}
                      errorMessage={errors.playTime?.message}
                      {...register('playTime')}
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="league-cost" className={styles.label}>
                      Valor por jogador (R$)
                    </label>
                    <Input
                      id="league-cost"
                      form="new-league-form"
                      autoComplete="off"
                      inputMode="decimal"
                      placeholder="12"
                      error={!!errors.costAmount}
                      errorMessage={errors.costAmount?.message}
                      {...register('costAmount')}
                    />
                  </div>
                </div>
                <div className={styles.field}>
                  <label htmlFor="league-place" className={styles.label}>
                    Local
                  </label>
                  <Input
                    id="league-place"
                    form="new-league-form"
                    autoComplete="off"
                    placeholder="Quadra do Parque"
                    error={!!errors.placeName}
                    errorMessage={errors.placeName?.message}
                    {...register('placeName')}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="league-map" className={styles.label}>
                    Endereço ou link do mapa
                  </label>
                  <Input
                    id="league-map"
                    form="new-league-form"
                    autoComplete="off"
                    placeholder="Rua, número ou https://maps.google.com/..."
                    error={!!errors.mapUrl}
                    errorMessage={errors.mapUrl?.message}
                    {...register('mapUrl')}
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="league-max" className={styles.label}>
                    Máximo de jogadores
                  </label>
                  <Input
                    id="league-max"
                    form="new-league-form"
                    autoComplete="off"
                    inputMode="numeric"
                    placeholder="14"
                    error={!!errors.maxPlayersText}
                    errorMessage={errors.maxPlayersText?.message}
                    {...register('maxPlayersText')}
                  />
                </div>
                <span className={styles.hint}>
                  Cada rodada nova já abre a sala com esses dados. A data você escolhe na sala.
                </span>
              </div>
            )}
            <Button
              type="submit"
              form="new-league-form"
              disabled={createLeague.isPending}
              aria-label="Criar liga"
              className={styles.submit}
            >
              <Plus size={18} aria-hidden="true" />
              {createLeague.isPending ? 'Criando...' : 'Criar liga'}
            </Button>
          </div>
        </section>
      )}
      {renderList()}
    </>
  );
};

/**
 * Open only with flag `league` on and a signed-in user. Anyone else gets the same not-found page
 * as an unknown path, so the route does not reveal an unreleased feature.
 */
const LeaguesPage = () => {
  const league = useFlagState('league');
  const auth = useFlagState('auth');
  const me = useMeQuery(auth.enabled);

  if (league.isLoading || auth.isLoading || (auth.enabled && me.isPending)) {
    return (
      <LeaguesFrame>
        <ListSkeleton />
      </LeaguesFrame>
    );
  }
  if (!league.enabled || !me.data) return <PageNotFound />;
  // The same frame as the loading state, so the page structure is not remounted when the data arrives.
  return (
    <LeaguesFrame>
      <LeaguesContent />
    </LeaguesFrame>
  );
};

export default LeaguesPage;
