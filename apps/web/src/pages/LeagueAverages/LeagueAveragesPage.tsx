import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { PageNotFound } from '../../components/PageNotFound';
import { BodySkeleton, LeagueFrame } from '../../components/LeagueFrame';
import { useFlagState } from '../../hooks/useFlag';
import { useMeQuery } from '../../hooks/api/authHooks';
import { useLeague, useLeagueHistory } from '../../hooks/api/leagueHooks';
import { isNotFoundError } from '../../utils/apiErrors';
import { formatTenths } from '../../utils/leagueScores';
import {
  rankAssisters,
  rankAttendance,
  rankGoalsPerGame,
  rankScorers,
  type RankedEntry,
} from '../../utils/leagueStats';
// The list, row and empty-text classes come from the leagues page, so every league page shares one chunk.
import shell from '../Leagues/LeaguesPage.module.css';

const SUBTITLE = 'Notas, gols, assistências e presença de cada fixo.';

type TabId = 'notas' | 'gols' | 'assistencias' | 'gols-jogo' | 'presenca';

const TABS: { id: TabId; label: string; empty: string }[] = [
  {
    id: 'notas',
    label: 'Notas',
    empty: 'As médias aparecem depois da primeira rodada com notas.',
  },
  { id: 'gols', label: 'Artilharia', empty: 'Ninguém marcou gol ainda.' },
  { id: 'assistencias', label: 'Assistências', empty: 'Ninguém deu assistência ainda.' },
  {
    id: 'gols-jogo',
    label: 'Gols por jogo',
    empty: 'Aparece depois da primeira rodada com gols anotados.',
  },
  { id: 'presenca', label: 'Presença', empty: 'A presença aparece depois da primeira rodada.' },
];

const AveragesContent = ({ leagueId }: { leagueId: string }) => {
  const league = useLeague(leagueId);
  const history = useLeagueHistory(leagueId);
  const [activeTab, setActiveTab] = useState<TabId>('notas');

  if (league.error && isNotFoundError(league.error)) return <PageNotFound />;

  const backProps = {
    backTo: `/leagues/${leagueId}`,
    backText: league.data?.name ?? 'a liga',
    subtitle: SUBTITLE,
  };

  const nameOf = (playerId: string) =>
    league.data?.players.find((player) => player.id === playerId)?.name;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const current = TABS.findIndex((item) => item.id === activeTab);
    const next = TABS[(current + step + TABS.length) % TABS.length]!;
    setActiveTab(next.id);
    document.getElementById(`stats-tab-${next.id}`)?.focus();
  };

  const renderBody = () => {
    if (league.isPending || history.isPending) return <BodySkeleton />;
    if (history.error) return <p className={shell.empty}>Não foi possível carregar as notas.</p>;
    const data = history.data;
    const tab = TABS.find((item) => item.id === activeTab) ?? TABS[0]!;
    const stats = data?.stats ?? [];
    const entries = (): RankedEntry[] => {
      switch (tab.id) {
        case 'notas':
          return (data?.averages ?? []).map((average, index) => ({
            playerId: average.playerId,
            value: average.averageTenths,
            position: index + 1,
            label: formatTenths(average.averageTenths),
            detail:
              average.rounds === 1 ? '1 rodada avaliada' : `${average.rounds} rodadas avaliadas`,
          }));
        case 'gols':
          return rankScorers(stats);
        case 'assistencias':
          return rankAssisters(stats);
        case 'gols-jogo':
          return rankGoalsPerGame(stats);
        case 'presenca':
          return rankAttendance(stats, data?.rounds.length ?? 0);
      }
    };
    const ranking = entries();
    return (
      <>
        <div className={shell.tabs} role="tablist" aria-label="Estatísticas da liga">
          {TABS.map((item) => (
            <Button
              key={item.id}
              role="tab"
              variant={item.id === tab.id ? 'primary' : 'secondary'}
              size="small"
              id={`stats-tab-${item.id}`}
              aria-selected={item.id === tab.id}
              aria-controls="stats-panel"
              aria-label={item.label}
              tabIndex={item.id === tab.id ? 0 : -1}
              onClick={() => setActiveTab(item.id)}
              onKeyDown={handleTabKeyDown}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <div id="stats-panel" role="tabpanel" aria-labelledby={`stats-tab-${tab.id}`}>
          {ranking.length === 0 ? (
            <p className={shell.empty}>{tab.empty}</p>
          ) : (
            <ul className={shell.list} aria-label={`${tab.label} dos jogadores`}>
              {ranking.map((entry) => (
                <li key={entry.playerId} className={shell.average}>
                  <span className={entry.position === 1 ? shell.positionTop : shell.position}>
                    {entry.position}
                  </span>
                  <span className={shell.averageName}>
                    {nameOf(entry.playerId)}
                    <small className={shell.averageRounds}>{entry.detail}</small>
                  </span>
                  <span className={shell.averageValue}>{entry.label}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </>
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
