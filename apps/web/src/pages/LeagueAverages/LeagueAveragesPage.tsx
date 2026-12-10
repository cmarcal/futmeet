import { useParams } from 'react-router-dom';
import { LeagueStatsTabs } from '../../components/LeagueStatsTabs';
import { PageNotFound } from '../../components/PageNotFound';
import { BodySkeleton, LeagueFrame } from '../../components/LeagueFrame';
import { useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useLeague, useLeagueHistory } from '../../hooks/api/leagueHooks';
import { isNotFoundError } from '../../utils/apiErrors';
// The list, row and empty-text classes come from the leagues page, so every league page shares one chunk.
import shell from '../Leagues/LeaguesPage.module.css';

const SUBTITLE = 'Notas, gols, assistências e presença de cada fixo.';

const AveragesContent = ({ leagueId }: { leagueId: string }) => {
  const league = useLeague(leagueId);
  const history = useLeagueHistory(leagueId);

  if (league.error && isNotFoundError(league.error)) return <PageNotFound />;

  const backProps = {
    backTo: `/leagues/${leagueId}`,
    backText: league.data?.name ?? 'a liga',
    subtitle: SUBTITLE,
  };

  const nameOf = (playerId: string) =>
    league.data?.players.find((player) => player.id === playerId)?.name;

  const renderBody = () => {
    if (league.isPending || history.isPending) return <BodySkeleton />;
    if (history.error) return <p className={shell.empty}>Não foi possível carregar as notas.</p>;
    const data = history.data;
    return (
      <LeagueStatsTabs
        averages={data?.averages ?? []}
        stats={data?.stats ?? []}
        roundsHeld={data?.rounds.length ?? 0}
        nameOf={nameOf}
      />
    );
  };

  return (
    <LeagueFrame title="Estatísticas" {...backProps}>
      {renderBody()}
    </LeagueFrame>
  );
};

/**
 * Open only with flags `league` and `league-scores` on and a signed-in user. Anyone else gets the
 * same not-found page as an unknown path, and no league request is made.
 */
const LeagueAveragesPage = () => {
  const { leagueId } = useParams<{ leagueId: string }>();
  const league = useFlagState('league');
  const scores = useFlagState('league-scores');
  const auth = useFlagState('auth');
  const me = useMeQuery(auth.enabled);

  if (league.isLoading || scores.isLoading || auth.isLoading || (auth.enabled && me.isPending)) {
    return (
      <LeagueFrame title={null} backTo="/leagues" backText="Minhas ligas" subtitle={SUBTITLE}>
        <BodySkeleton />
      </LeagueFrame>
    );
  }
  if (!league.enabled || !scores.enabled || !me.data || !leagueId) return <PageNotFound />;
  return <AveragesContent leagueId={leagueId} />;
};

export default LeagueAveragesPage;
