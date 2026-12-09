import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CirclePlay, House, Pencil, Plus, Trash2, Trophy } from 'lucide-react';
import type {
  LeagueHistoryRound,
  LeaguePlayer,
  LeaguePlayerKind,
  PlayerRole,
} from '@futmeet/shared/types';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { Alert } from '../../components/Alert';
import { PageNotFound } from '../../components/PageNotFound';
import { Skeleton } from '../../components/Skeleton';
import { RoomDetailsSummary, hasRoomDetails } from '../../components/RoomDetailsSummary';
import { LeaguePlayerRow } from '../../components/LeaguePlayerRow';
import { LeagueDeleteSheet } from '../../components/LeagueDeleteSheet';
import { LeagueRoundSheet } from '../../components/LeagueRoundSheet';
import { LeagueScoresSheet, type ScoreRow } from '../../components/LeagueScoresSheet';
import { useFlag, useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import {
  useAddLeaguePlayer,
  useCreateRound,
  useDeleteLeague,
  useLeague,
  useLeagueHistory,
  useLeagueRounds,
  useRemoveLeaguePlayer,
  useSaveRoundScores,
  useUpdateLeague,
  useUpdateLeaguePlayer,
} from '../../hooks/api/leagueHooks';
import {
  CLEARED_LEAGUE_DETAILS,
  formToLeagueDetailsPatch,
  leagueDetailsResolver,
  leagueDetailsToForm,
  type LeagueFormValues,
} from '../../schemas/leagueSchemas';
import { createAddPlayerSchema, type AddPlayerInput } from '../../schemas/playerSchemas';
import { ApiError } from '../../api/client';
import type { ScoreChange } from '../../api/leagues';
import { getApiErrorMessage, isNotFoundError } from '../../utils/apiErrors';
import { formatTenths, joinNames } from '../../utils/leagueScores';
// The page chrome and form classes come from the leagues page, so both share one CSS chunk.
import shell from '../Leagues/LeaguesPage.module.css';
import styles from './LeaguePage.module.css';

const DUPLICATE_MESSAGE = 'Já existe um jogador com esse nome. Use "Lucas S." para diferenciar.';
const FULL_MESSAGE = 'A liga já tem o máximo de jogadores.';
const EMPTY_ROUND_MESSAGE = 'Ninguém entraria na sala. Marque um rotativo ou adicione fixos.';
const NOT_ELIGIBLE_MESSAGE =
  'Alguém da lista não é fixo nesta rodada. Atualize a página e tente de novo.';
const NAME_REQUIRED_MESSAGE = 'Digite o nome do jogador.';

const addPlayerSchema = createAddPlayerSchema(NAME_REQUIRED_MESSAGE);

const getPlayerErrorMessage = (error: Error): string => {
  if (error instanceof ApiError && error.code === 'LEAGUE_PLAYER_NAME_TAKEN') {
    return DUPLICATE_MESSAGE;
  }
  if (error instanceof ApiError && error.code === 'LEAGUE_FULL') return FULL_MESSAGE;
  return getApiErrorMessage(error);
};

const getRoundErrorMessage = (error: Error): string => {
  if (error instanceof ApiError && error.code === 'LEAGUE_EMPTY_ROUND') return EMPTY_ROUND_MESSAGE;
  return getApiErrorMessage(error);
};

const getScoresErrorMessage = (error: Error): string => {
  if (error instanceof ApiError && error.code === 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE') {
    return NOT_ELIGIBLE_MESSAGE;
  }
  return getApiErrorMessage(error);
};

const formatRoundDate = (createdAt: string | Date): string =>
  new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(
    new Date(createdAt)
  );

interface DetailsEditorProps {
  initial: LeagueFormValues;
  isPending: boolean;
  error: Error | null;
  onSave: (values: LeagueFormValues) => void;
  onClear: () => void;
}

const DetailsEditor = ({ initial, isPending, error, onSave, onClear }: DetailsEditorProps) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LeagueFormValues>({ resolver: leagueDetailsResolver, defaultValues: initial });

  return (
    <form
      id="league-details-form"
      className={shell.form}
      onSubmit={handleSubmit(onSave)}
      noValidate
      aria-label="Detalhes da liga"
    >
      {error && <Alert variant="error">{getApiErrorMessage(error)}</Alert>}
      <div className={shell.row}>
        <div className={shell.field}>
          <label htmlFor="league-time" className={shell.label}>
            Horário
          </label>
          <Input
            id="league-time"
            type="time"
            autoComplete="off"
            error={!!errors.playTime}
            errorMessage={errors.playTime?.message}
            {...register('playTime')}
          />
        </div>
        <div className={shell.field}>
          <label htmlFor="league-cost" className={shell.label}>
            Valor por jogador (R$)
          </label>
          <Input
            id="league-cost"
            inputMode="decimal"
            autoComplete="off"
            placeholder="25,00"
            error={!!errors.costAmount}
            errorMessage={errors.costAmount?.message}
            {...register('costAmount')}
          />
        </div>
      </div>
      <div className={shell.field}>
        <label htmlFor="league-place" className={shell.label}>
          Local
        </label>
        <Input
          id="league-place"
          autoComplete="off"
          placeholder="Arena Sul"
          error={!!errors.placeName}
          errorMessage={errors.placeName?.message}
          {...register('placeName')}
        />
      </div>
      <div className={shell.field}>
        <label htmlFor="league-map" className={shell.label}>
          Link do mapa
        </label>
        <Input
          id="league-map"
          autoComplete="off"
          placeholder="https://maps.app.goo.gl/..."
          error={!!errors.mapUrl}
          errorMessage={errors.mapUrl?.message}
          {...register('mapUrl')}
        />
      </div>
      <div className={shell.field}>
        <label htmlFor="league-max" className={shell.label}>
          Máximo de jogadores
        </label>
        <Input
          id="league-max"
          inputMode="numeric"
          autoComplete="off"
          placeholder="14"
          error={!!errors.maxPlayersText}
          errorMessage={errors.maxPlayersText?.message}
          {...register('maxPlayersText')}
        />
      </div>
      <Button type="submit" disabled={isPending} aria-label="Salvar detalhes">
        {isPending ? 'Salvando...' : 'Salvar detalhes'}
      </Button>
      <Button
        variant="secondary"
        onClick={onClear}
        disabled={isPending}
        aria-label="Limpar detalhes"
      >
        Limpar detalhes
      </Button>
    </form>
  );
};

/** The page structure (pitch surface, navigation, title block), so it stays put while the data loads. */
const LeagueFrame = ({ title, children }: { title: string | null; children: ReactNode }) => {
  const navigate = useNavigate();
  const handleHome = () => navigate('/');

  return (
    <div className={shell.page} data-surface="pitch">
      <Layout width="narrow" className={shell.layout}>
        <div className={shell.container}>
          <nav className={shell.topBar} aria-label="Navegação">
            <Link
              to="/leagues"
              className={shell.backLink}
              aria-label="Voltar para Minhas ligas"
              tabIndex={0}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Minhas ligas</span>
            </Link>
            <Button
              variant="secondary"
              size="compact"
              onClick={handleHome}
              className={shell.homeButton}
              aria-label="Página inicial"
            >
              <House size={16} aria-hidden="true" />
            </Button>
          </nav>
          <header className={shell.header}>
            {title === null ? (
              <Skeleton variant="card" />
            ) : (
              <h1 className={shell.title}>{title}</h1>
            )}
            <p className={shell.subtitle}>
              Só quem é fixo recebe nota. Quem joga de vez em quando fica como rotativo.
            </p>
          </header>
          {children}
        </div>
      </Layout>
    </div>
  );
};

/** Card-shaped placeholders for the sections that wait for the league. */
const BodySkeleton = () => (
  <div className={shell.list} role="status" aria-busy="true">
    <span className={shell.srOnly}>Carregando</span>
    {[0, 1, 2].map((row) => (
      <Skeleton key={row} variant="card" />
    ))}
  </div>
);

const LeagueContent = ({ leagueId }: { leagueId: string }) => {
  const navigate = useNavigate();
  const league = useLeague(leagueId);
  const rounds = useLeagueRounds(leagueId);
  const updateLeague = useUpdateLeague(leagueId);
  const addPlayer = useAddLeaguePlayer(leagueId);
  const updatePlayer = useUpdateLeaguePlayer(leagueId);
  const removePlayer = useRemoveLeaguePlayer(leagueId);
  const createRound = useCreateRound(leagueId);
  const deleteLeague = useDeleteLeague(leagueId);
  const scoresOn = useFlag('league-scores');
  const history = useLeagueHistory(leagueId, scoresOn);
  const saveScores = useSaveRoundScores(leagueId);
  const [scoresRoundId, setScoresRoundId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pickerId, setPickerId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddPlayerInput>({
    resolver: zodResolver(addPlayerSchema),
    defaultValues: { name: '' },
  });

  const handleRetry = () => {
    void league.refetch();
  };

  const handleToggleEditing = () => {
    updateLeague.reset();
    setEditing((open) => !open);
  };

  const handleSaveDetails = (values: LeagueFormValues) => {
    updateLeague.mutate(
      { details: formToLeagueDetailsPatch(values) },
      { onSuccess: () => setEditing(false) }
    );
  };

  const handleClearDetails = () => {
    updateLeague.mutate(
      { details: CLEARED_LEAGUE_DETAILS },
      { onSuccess: () => setEditing(false) }
    );
  };

  const addAs = (kind: LeaguePlayerKind) =>
    handleSubmit(({ name }) => {
      setListError(null);
      addPlayer.mutate(
        { name, kind },
        {
          onSuccess: () => reset(),
          onError: (error) => setListError(getPlayerErrorMessage(error)),
        }
      );
    });

  const handleFormSubmit = addAs('regular');
  const handleAddRotating = addAs('rotating');

  const handleSetRole = (playerId: string, role: PlayerRole | null) => {
    setListError(null);
    updatePlayer.mutate(
      { playerId, role },
      { onError: (error) => setListError(getPlayerErrorMessage(error)) }
    );
  };

  const handleToggleKind = (player: LeaguePlayer) => {
    setListError(null);
    updatePlayer.mutate(
      { playerId: player.id, kind: player.kind === 'regular' ? 'rotating' : 'regular' },
      { onError: (error) => setListError(getPlayerErrorMessage(error)) }
    );
  };

  const handleRemove = (playerId: string) => {
    setListError(null);
    removePlayer.mutate(playerId, {
      onError: (error) => setListError(getPlayerErrorMessage(error)),
    });
  };

  const handlePickerOpenChange = (playerId: string, open: boolean) =>
    setPickerId(open ? playerId : null);

  const handleOpenSheet = () => {
    createRound.reset();
    setSheetOpen(true);
  };

  const handleCloseSheet = () => setSheetOpen(false);

  const handleOpenDelete = () => {
    deleteLeague.reset();
    setDeleteOpen(true);
  };

  const handleCloseDelete = () => setDeleteOpen(false);

  const handleDelete = () => {
    const name = league.data?.name ?? '';
    deleteLeague.mutate(undefined, {
      onSuccess: () => navigate('/leagues', { state: { deleted: name } }),
    });
  };

  const handleOpenScores = (roundId: string) => {
    saveScores.reset();
    setScoresRoundId(roundId);
  };

  const handleCloseScores = () => setScoresRoundId(null);

  const handleCreateRound = (rotatingPlayerIds: string[]) => {
    createRound.mutate(
      { rotatingPlayerIds },
      { onSuccess: (round) => navigate(`/waiting-room/${round.roomId}`) }
    );
  };

  if (league.isPending) {
    return (
      <LeagueFrame title={null}>
        <BodySkeleton />
      </LeagueFrame>
    );
  }
  if (league.error && isNotFoundError(league.error)) return <PageNotFound />;

  const renderPlayers = (kind: LeaguePlayerKind, empty: string) => {
    const players = (league.data?.players ?? []).filter((player) => player.kind === kind);
    if (players.length === 0) return <p className={shell.empty}>{empty}</p>;
    return (
      <ul className={shell.list}>
        {players.map((player) => (
          <LeaguePlayerRow
            key={player.id}
            player={player}
            pickerOpen={pickerId === player.id}
            onPickerOpenChange={handlePickerOpenChange}
            onSetRole={handleSetRole}
            onToggleKind={handleToggleKind}
            onRemove={handleRemove}
          />
        ))}
      </ul>
    );
  };

  const nameOf = (playerId: string) =>
    league.data?.players.find((player) => player.id === playerId)?.name;

  const renderAverages = () => {
    if (history.error) return <p className={shell.empty}>Não foi possível carregar as notas.</p>;
    const averages = history.data?.averages ?? [];
    if (averages.length === 0) {
      return <p className={shell.empty}>As médias aparecem depois da primeira rodada com notas.</p>;
    }
    return (
      <ul className={shell.list}>
        {averages.map((average, index) => (
          <li key={average.playerId} className={styles.average}>
            <span className={index === 0 ? styles.positionTop : styles.position}>{index + 1}</span>
            <span className={styles.averageName}>
              {nameOf(average.playerId)}
              <small className={styles.averageRounds}>
                {average.rounds === 1 ? '1 rodada avaliada' : `${average.rounds} rodadas avaliadas`}
              </small>
            </span>
            <span className={styles.averageValue}>{formatTenths(average.averageTenths)}</span>
          </li>
        ))}
      </ul>
    );
  };

  const renderScores = (round: LeagueHistoryRound) => {
    const { bestOfWeek } = round;
    const names = bestOfWeek?.playerIds.map(nameOf).filter((name) => name !== undefined) ?? [];
    return (
      <>
        {bestOfWeek ? (
          <p className={styles.best}>
            <Trophy size={16} aria-hidden="true" />
            <span>
              Melhor da semana: {joinNames(names)}{' '}
              <small className={styles.bestNote}>nota {formatTenths(bestOfWeek.valueTenths)}</small>
            </span>
          </p>
        ) : (
          <p className={styles.noScores}>Sem notas ainda.</p>
        )}
        <Button
          variant={bestOfWeek ? 'secondary' : 'primary'}
          size="compact"
          className={styles.scoresButton}
          onClick={() => handleOpenScores(round.id)}
          aria-label={`${bestOfWeek ? 'Editar' : 'Lançar'} notas da rodada ${round.number}`}
        >
          {bestOfWeek && <Pencil size={14} aria-hidden="true" />}
          {bestOfWeek ? 'Editar notas' : 'Lançar notas'}
        </Button>
      </>
    );
  };

  const renderRounds = () => {
    if (rounds.error) return <p className={shell.empty}>Não foi possível carregar as rodadas.</p>;
    if (!rounds.data || rounds.data.length === 0) {
      return <p className={shell.empty}>Nenhuma rodada ainda.</p>;
    }
    const latestNumber = Math.max(...rounds.data.map((item) => item.number));
    return (
      <ul className={shell.list}>
        {rounds.data.map((round) => {
          const scored = history.data?.rounds.find((item) => item.id === round.id);
          // Only the newest round's room is offered, and not once its grades are in: the round is over.
          const isGraded = scoresOn && !!scored && scored.scores.length > 0;
          const isOpenable = round.number === latestNumber && !isGraded;
          return (
            <li key={round.id} className={styles.round}>
              <div className={styles.roundHead}>
                <span className={styles.roundNumber}>{round.number}</span>
                <span>Rodada de {formatRoundDate(round.createdAt)}</span>
                {isOpenable && (
                  <Link
                    to={`/waiting-room/${round.roomId}`}
                    className={styles.roundLink}
                    aria-label={`Abrir sala da rodada ${round.number}`}
                    tabIndex={0}
                  >
                    abrir sala
                  </Link>
                )}
              </div>
              {scoresOn && scored && renderScores(scored)}
            </li>
          );
        })}
      </ul>
    );
  };

  /** A round without `playerIds` (created before the field existed) falls back to every current regular. */
  const playedRound = (round: LeagueHistoryRound, players: LeaguePlayer[]): LeaguePlayer[] => {
    if (round.playerIds.length === 0) return players;
    const played = new Set(round.playerIds);
    return players.filter((player) => played.has(player.id));
  };

  const scoreRows = (round: LeagueHistoryRound): ScoreRow[] => {
    const grades = new Map(round.scores.map((score) => [score.playerId, score.valueTenths]));
    return playedRound(round, league.data?.players ?? [])
      .filter((player) => player.kind === 'regular' || grades.has(player.id))
      .map((player) => ({
        playerId: player.id,
        name: player.name,
        valueTenths: grades.get(player.id) ?? null,
        editable: player.kind === 'regular',
      }));
  };

  const rotatingNames = (round: LeagueHistoryRound): string[] => {
    if (round.playerIds.length === 0) return [];
    const graded = new Set(round.scores.map((score) => score.playerId));
    return playedRound(round, league.data?.players ?? [])
      .filter((player) => player.kind === 'rotating' && !graded.has(player.id))
      .map((player) => player.name);
  };

  const scoresRound = history.data?.rounds.find((round) => round.id === scoresRoundId);

  const handleSaveScores = (changes: ScoreChange[]) => {
    if (!scoresRoundId) return;
    saveScores.mutate(
      { roundId: scoresRoundId, scores: changes },
      { onSuccess: handleCloseScores }
    );
  };

  const renderBody = () => {
    if (league.error || !league.data) {
      return (
        <Alert variant="error">
          <p className={shell.errorText}>{getApiErrorMessage(league.error)}</p>
          <Button variant="secondary" size="compact" onClick={handleRetry}>
            Tentar novamente
          </Button>
        </Alert>
      );
    }
    const { details, players } = league.data;
    const roomDetails = {
      date: null,
      time: details.playTime,
      placeName: details.placeName,
      mapUrl: details.mapUrl,
      costPerPlayerCents: details.costPerPlayerCents,
      maxPlayers: details.maxPlayers,
    };
    return (
      <>
        <section className={styles.summary} aria-label="Resumo da liga">
          {hasRoomDetails(roomDetails) ? (
            <RoomDetailsSummary details={roomDetails} embedded />
          ) : (
            <p className={shell.hint}>Sem detalhes ainda.</p>
          )}
          <Button
            variant="secondary"
            size="compact"
            onClick={handleToggleEditing}
            aria-expanded={editing}
            aria-controls="league-details-form"
            aria-label="Editar detalhes"
          >
            Editar detalhes
          </Button>
        </section>
        {editing && (
          <DetailsEditor
            initial={leagueDetailsToForm(details)}
            isPending={updateLeague.isPending}
            error={updateLeague.error}
            onSave={handleSaveDetails}
            onClear={handleClearDetails}
          />
        )}
        <Button
          className={styles.newRound}
          onClick={handleOpenSheet}
          aria-label="Nova rodada"
          disabled={players.length === 0}
        >
          <CirclePlay size={18} aria-hidden="true" />
          Nova rodada
        </Button>
        <h2 className={styles.section}>Fixos</h2>
        {renderPlayers('regular', 'Nenhum fixo ainda.')}
        <h2 className={styles.section}>Rotativos</h2>
        {renderPlayers('rotating', 'Nenhum rotativo ainda.')}
        <form
          className={styles.add}
          onSubmit={handleFormSubmit}
          noValidate
          aria-label="Novo jogador"
        >
          <Input
            aria-label="Nome do jogador"
            placeholder="Digite o nome do jogador"
            autoComplete="off"
            error={!!errors.name}
            errorMessage={errors.name?.message}
            {...register('name')}
          />
          <div className={styles.addButtons}>
            <Button type="submit" disabled={addPlayer.isPending} aria-label="Adicionar como fixo">
              <Plus size={18} aria-hidden="true" />
              Fixo
            </Button>
            <Button
              className={styles.rotating}
              onClick={handleAddRotating}
              disabled={addPlayer.isPending}
              aria-label="Adicionar como rotativo"
            >
              <Plus size={18} aria-hidden="true" />
              Rotativo
            </Button>
          </div>
        </form>
        {listError && (
          <p className={shell.error} role="alert">
            {listError}
          </p>
        )}
        {scoresOn && (
          <>
            <h2 className={styles.section}>Médias</h2>
            {renderAverages()}
          </>
        )}
        <h2 className={styles.section}>Rodadas</h2>
        {renderRounds()}
        {/* The API only returns the leagues of the signed-in owner, so a loaded league is the user's own. */}
        <section className={styles.danger} aria-label="Excluir liga">
          <Button
            variant="secondary"
            size="medium"
            onClick={handleOpenDelete}
            aria-label="Excluir liga"
            className={styles.dangerButton}
          >
            <Trash2 size={18} aria-hidden="true" />
            Excluir liga
          </Button>
          <p className={shell.hint}>Só você, o dono, vê este botão.</p>
        </section>
        {scoresOn && scoresRound && (
          <LeagueScoresSheet
            open
            key={scoresRound.id}
            roundNumber={scoresRound.number}
            rows={scoreRows(scoresRound)}
            rotatingNames={rotatingNames(scoresRound)}
            isPending={saveScores.isPending}
            errorMessage={saveScores.error ? getScoresErrorMessage(saveScores.error) : null}
            onSave={handleSaveScores}
            onClose={handleCloseScores}
          />
        )}
        <LeagueDeleteSheet
          open={deleteOpen}
          leagueName={league.data?.name ?? ''}
          playerCount={players.length}
          roundCount={rounds.data?.length ?? 0}
          isPending={deleteLeague.isPending}
          errorMessage={deleteLeague.error ? getApiErrorMessage(deleteLeague.error) : null}
          onConfirm={handleDelete}
          onClose={handleCloseDelete}
        />
        <LeagueRoundSheet
          open={sheetOpen}
          rotatingPlayers={players.filter((player) => player.kind === 'rotating')}
          isPending={createRound.isPending}
          errorMessage={createRound.error ? getRoundErrorMessage(createRound.error) : null}
          onConfirm={handleCreateRound}
          onClose={handleCloseSheet}
        />
      </>
    );
  };

  return <LeagueFrame title={league.data?.name ?? 'Liga'}>{renderBody()}</LeagueFrame>;
};

/**
 * Open only with flag `league` on and a signed-in user, like the leagues list. Anyone else gets
 * the same not-found page as an unknown path, and no league request is made.
 */
const LeaguePage = () => {
  const { leagueId } = useParams<{ leagueId: string }>();
  const league = useFlagState('league');
  const auth = useFlagState('auth');
  const me = useMeQuery(auth.enabled);

  if (league.isLoading || auth.isLoading || (auth.enabled && me.isPending)) {
    return (
      <LeagueFrame title={null}>
        <BodySkeleton />
      </LeagueFrame>
    );
  }
  if (!league.enabled || !me.data || !leagueId) return <PageNotFound />;
  return <LeagueContent leagueId={leagueId} />;
};

export default LeaguePage;
