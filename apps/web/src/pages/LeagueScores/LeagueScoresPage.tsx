import { useNavigate, useParams } from 'react-router-dom';
import { LeagueScoresForm } from '../../components/LeagueScoresForm';
import { PageNotFound } from '../../components/PageNotFound';
import { BodySkeleton, LeagueFrame } from '../../components/LeagueFrame';
import { useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useLeague, useLeagueHistory, useSaveRoundScores } from '../../hooks/api/leagueHooks';
import type { ScoreChange } from '../../api/leagues';
import { isNotFoundError } from '../../utils/apiErrors';
import { getScoresErrorMessage, rotatingNames, scoreRows } from '../../utils/leagueRounds';
// The empty-text class comes from the leagues page, so every league page shares one chunk.
import shell from '../Leagues/LeaguesPage.module.css';

const EDIT_SUBTITLE =
  'Nota de 0 a 10 para cada fixo que jogou, com uma casa decimal (7,5). Deixe em branco quem não foi avaliado. Gols e assistências são opcionais.';
const READ_ONLY_SUBTITLE =
  'As notas desta rodada já foram fechadas e não podem mais ser alteradas.';

const ScoresContent = ({ leagueId, roundId }: { leagueId: string; roundId: string }) => {
  const navigate = useNavigate();
  const league = useLeague(leagueId);
  const history = useLeagueHistory(leagueId);
  const saveScores = useSaveRoundScores(leagueId);

  if (league.error && isNotFoundError(league.error)) return <PageNotFound />;

  const backTo = `/leagues/${leagueId}`;
  const backText = league.data?.name ?? 'a liga';
  const rounds = history.data?.rounds ?? [];
  const round = rounds.find((item) => item.id === roundId);
  const loading = league.isPending || history.isPending;
  if (!loading && !history.error && !round) return <PageNotFound />;

  const latestNumber = Math.max(0, ...rounds.map((item) => item.number));
  const readOnly = !!round && round.number !== latestNumber;
  const players = league.data?.players ?? [];

  const handleClose = () => navigate(backTo);
  const handleSave = (changes: ScoreChange[]) =>
    saveScores.mutate({ roundId, scores: changes }, { onSuccess: handleClose });

  const renderBody = () => {
    if (loading) return <BodySkeleton />;
    if (history.error || !round) {
      return <p className={shell.empty}>Não foi possível carregar as notas.</p>;
    }
    return (
      <LeagueScoresForm
        rows={scoreRows(round, players)}
        rotatingNames={rotatingNames(round, players)}
        readOnly={readOnly}
        isPending={saveScores.isPending}
        errorMessage={saveScores.error ? getScoresErrorMessage(saveScores.error) : null}
        onSave={handleSave}
        onClose={handleClose}
      />
    );
  };

  return (
    <LeagueFrame
      title={round ? `Notas da rodada ${round.number}` : null}
      subtitle={readOnly ? READ_ONLY_SUBTITLE : EDIT_SUBTITLE}
      backTo={backTo}
      backText={backText}
    >
      {renderBody()}
    </LeagueFrame>
  );
};

/**
 * Open only with flags `league` and `league-scores` on and a signed-in user. Anyone else gets the
 * same not-found page as an unknown path, and no league request is made.
 */
const LeagueScoresPage = () => {
  const { leagueId, roundId } = useParams<{ leagueId: string; roundId: string }>();
  const league = useFlagState('league');
  const scores = useFlagState('league-scores');
  const auth = useFlagState('auth');
  const me = useMeQuery(auth.enabled);

  if (league.isLoading || scores.isLoading || auth.isLoading || (auth.enabled && me.isPending)) {
    return (
      <LeagueFrame title={null} backTo="/leagues" backText="Minhas ligas" subtitle={EDIT_SUBTITLE}>
        <BodySkeleton />
      </LeagueFrame>
    );
  }
  if (!league.enabled || !scores.enabled || !me.data || !leagueId || !roundId) {
    return <PageNotFound />;
  }
  return <ScoresContent leagueId={leagueId} roundId={roundId} />;
};

export default LeagueScoresPage;
