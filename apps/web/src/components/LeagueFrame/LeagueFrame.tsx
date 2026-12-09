import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, House } from 'lucide-react';
import { Layout } from '../Layout';
import { Button } from '../Button';
import { Skeleton } from '../Skeleton';
// The page chrome classes come from the leagues page, so every league page shares one CSS chunk.
import shell from '../../pages/Leagues/LeaguesPage.module.css';

export interface LeagueFrameProps {
  /** The heading, or null while it loads (a skeleton takes its place). */
  title: string | null;
  subtitle: string;
  /** Where the back link goes and its visible text; defaults to the leagues list. */
  backTo?: string;
  backText?: string;
  children: ReactNode;
}

/** The league page structure (pitch surface, navigation, title block), so it stays put while data loads. */
export const LeagueFrame = ({
  title,
  subtitle,
  backTo = '/leagues',
  backText = 'Minhas ligas',
  children,
}: LeagueFrameProps) => {
  const navigate = useNavigate();
  const handleHome = () => navigate('/');

  return (
    <div className={shell.page} data-surface="pitch">
      <Layout width="narrow" className={shell.layout}>
        <div className={shell.container}>
          <nav className={shell.topBar} aria-label="Navegação">
            <Link
              to={backTo}
              className={shell.backLink}
              aria-label={`Voltar para ${backText}`}
              tabIndex={0}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>{backText}</span>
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
            <p className={shell.subtitle}>{subtitle}</p>
          </header>
          {children}
        </div>
      </Layout>
    </div>
  );
};

/** Card-shaped placeholders for the sections that wait for the data. */
export const BodySkeleton = () => (
  <div className={shell.list} role="status" aria-busy="true">
    <span className={shell.srOnly}>Carregando</span>
    {[0, 1, 2].map((row) => (
      <Skeleton key={row} variant="card" />
    ))}
  </div>
);
