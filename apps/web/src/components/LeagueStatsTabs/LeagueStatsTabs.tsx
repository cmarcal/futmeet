import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { LeaguePlayerAverage, LeaguePlayerStats } from '@futmeet/shared/types';
import { formatTenths } from '../../utils/leagueScores';
import {
  rankAssisters,
  rankAttendance,
  rankGoalsPerGame,
  rankScorers,
  type RankedEntry,
} from '../../utils/leagueStats';
// The list, row and empty-text classes come from the leagues page, so every league page shares one chunk.
import shell from '../../pages/Leagues/LeaguesPage.module.css';

export interface LeagueStatsTabsProps {
  /** Best average first. */
  averages: readonly LeaguePlayerAverage[];
  stats: readonly LeaguePlayerStats[];
  /** Rounds the league has held, the denominator of attendance. */
  roundsHeld: number;
  /** The name shown for a player id, or undefined to leave the name out. */
  nameOf: (playerId: string) => string | undefined;
}

type TabId = 'notas' | 'gols' | 'assistencias' | 'gols-jogo' | 'presenca';

/** `short` is what fits five to a row on a phone; `label` is the full name for screen readers and the list title. */
const TABS: { id: TabId; label: string; short: string; empty: string }[] = [
  {
    id: 'notas',
    label: 'Notas',
    short: 'Notas',
    empty: 'As médias aparecem depois da primeira rodada com notas.',
  },
  { id: 'gols', label: 'Artilharia', short: 'Gols', empty: 'Ninguém marcou gol ainda.' },
  {
    id: 'assistencias',
    label: 'Assistências',
    short: 'Assist.',
    empty: 'Ninguém deu assistência ainda.',
  },
  {
    id: 'gols-jogo',
    label: 'Gols por jogo',
    short: 'Gols/jogo',
    empty: 'Aparece depois da primeira rodada com gols anotados.',
  },
  {
    id: 'presenca',
    label: 'Presença',
    short: 'Presença',
    empty: 'A presença aparece depois da primeira rodada.',
  },
];

/** The league rankings as tabs: grades, top scorers, top assisters, goals per game and attendance. */
export const LeagueStatsTabs = ({ averages, stats, roundsHeld, nameOf }: LeagueStatsTabsProps) => {
  const [activeTab, setActiveTab] = useState<TabId>('notas');
  const tab = TABS.find((item) => item.id === activeTab) ?? TABS[0]!;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const current = TABS.findIndex((item) => item.id === activeTab);
    const next = TABS[(current + step + TABS.length) % TABS.length]!;
    setActiveTab(next.id);
    document.getElementById(`stats-tab-${next.id}`)?.focus();
  };

  const entries = (): RankedEntry[] => {
    switch (tab.id) {
      case 'notas':
        return averages.map((average, index) => ({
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
        return rankAttendance(stats, roundsHeld);
    }
  };
  const ranking = entries();

  return (
    <>
      <div className={shell.tabs} role="tablist" aria-label="Estatísticas da liga">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            className={shell.tab}
            id={`stats-tab-${item.id}`}
            aria-selected={item.id === tab.id}
            aria-controls="stats-panel"
            aria-label={item.label}
            tabIndex={item.id === tab.id ? 0 : -1}
            onClick={() => setActiveTab(item.id)}
            onKeyDown={handleTabKeyDown}
          >
            {item.short}
          </button>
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
