import { useParams } from 'react-router-dom';
import { PageNotFound } from '../../components/PageNotFound';
import { BodySkeleton, LeagueFrame } from '../../components/LeagueFrame';
import { useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useLeague, useLeagueHistory } from '../../hooks/api/leagueHooks';
import { isNotFoundError } from '../../utils/apiErrors';
import { formatTenths } from '../../utils/leagueScores';
// The list, row and empty-text classes come from the leagues page, so every league page shares one chunk.
import shell from '../Leagues/LeaguesPage.module.css';

const SUBTITLE = 'Média das notas de cada fixo, da maior para a menor.';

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
    const averages = history.data?.averages ?? [];
    if (averages.length === 0) {
      return <p className={shell.empty}>As médias aparecem depois da primeira rodada com notas.</p>;
    }
    return (
      <ul className={shell.list} aria-label="Médias dos jogadores">
        {averages.map((average, index) => (
          <li key={average.playerId} className={shell.average}>
            <span className={index === 0 ? shell.positionTop : shell.position}>{index + 1}</span>
            <span className={shell.averageName}>
              {nameOf(average.playerId)}
              <small className={shell.averageRounds}>
                {average.rounds === 1 ? '1 rodada avaliada' : `${average.rounds} rodadas avaliadas`}
              </small>
            </span>
            <span className={shell.averageValue}>{formatTenths(average.averageTenths)}</span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <LeagueFrame title="Médias" {...backProps}>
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
