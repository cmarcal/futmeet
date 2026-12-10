import { useParams } from 'react-router-dom';
import type { LeaguePlayerAverage, LeaguePlayerStats } from '@futmeet/shared/types';
import { LeagueStatsTabs } from '../../components/LeagueStatsTabs';
import { PageNotFound } from '../../components/PageNotFound';
import { BodySkeleton, LeagueFrame } from '../../components/LeagueFrame';
import { useFlagState } from '../../hooks/useFlag';
import { useSharedLeague } from '../../hooks/api/leagueHooks';
import { isNotFoundError } from '../../utils/apiErrors';
import { formatTenths, joinNames } from '../../utils/leagueScores';
// The list, row and empty-text classes come from the leagues page, so every league page shares one chunk.
import shell from '../Leagues/LeaguesPage.module.css';

const SUBTITLE = 'Notas, gols, assistências e presença de cada fixo.';

const identity = (name: string): string => name;

const SharedContent = ({ token }: { token: string }) => {
  const shared = useSharedLeague(token);

  if (shared.error && isNotFoundError(shared.error)) return <PageNotFound />;

  const frameProps = { backTo: '/', backText: 'FutMeet', subtitle: SUBTITLE };

  const renderBody = () => {
    if (shared.isPending) return <BodySkeleton />;
    if (shared.error || !shared.data) {
      return <p className={shell.empty}>Não foi possível carregar as estatísticas.</p>;
    }
    const { bestOfWeek, roundsHeld } = shared.data;
    // The page has names, not ids. A name is unique in a league, so it stands in for the id here.
    const averages: LeaguePlayerAverage[] = shared.data.averages.map((average) => ({
      playerId: average.name,
      averageTenths: average.averageTenths,
      rounds: average.rounds,
    }));
    const stats: LeaguePlayerStats[] = shared.data.stats.map(({ name, ...totals }) => ({
      playerId: name,
      ...totals,
    }));
    return (
      <>
        {bestOfWeek && (
          <p className={shell.hint}>
            Melhor da rodada {bestOfWeek.roundNumber}: {joinNames(bestOfWeek.names)}, nota{' '}
            {formatTenths(bestOfWeek.valueTenths)}
          </p>
        )}
        <LeagueStatsTabs
          averages={averages}
          stats={stats}
          roundsHeld={roundsHeld}
          nameOf={identity}
        />
      </>
    );
  };

  return (
    <LeagueFrame title={shared.data?.league.name ?? null} {...frameProps}>
      {renderBody()}
    </LeagueFrame>
  );
};

/**
 * The public, read-only stats of a league (ADR 20261210-046), opened with the token from the owner's link.
 * It needs no sign-in. Both league flags must be on; otherwise, and for an unknown or revoked token, it is the
 * same not-found page as an unknown path.
 */
const SharedLeaguePage = () => {
  const { token } = useParams<{ token: string }>();
  const league = useFlagState('league');
  const scores = useFlagState('league-scores');

  if (league.isLoading || scores.isLoading) {
    return (
      <LeagueFrame title={null} backTo="/" backText="FutMeet" subtitle={SUBTITLE}>
        <BodySkeleton />
      </LeagueFrame>
    );
  }
  if (!league.enabled || !scores.enabled || !token) return <PageNotFound />;
  return <SharedContent token={token} />;
};

export default SharedLeaguePage;
