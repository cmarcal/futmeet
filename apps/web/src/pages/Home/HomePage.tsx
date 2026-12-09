import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Link2,
  Loader2,
  Play,
  Shuffle,
  Star,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Alert } from '../../components/Alert';
import { AccountMenu } from '../../components/AccountMenu';
import { LeagueSignInSheet } from '../../components/LeagueSignInSheet';
import { useAccount } from '../../hooks/useAccount';
import { useFlag } from '../../hooks/useFlag';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { useCreateRoom } from '../../hooks/api/roomHooks';
import { clearOtherErrors, firstMutationError } from '../../hooks/api/mutationErrors';
import { getApiErrorMessage } from '../../utils/apiErrors';
import styles from './HomePage.module.css';

const STEPS = [
  { id: 'players', label: 'Adicione os jogadores', Icon: UserPlus },
  { id: 'priority', label: 'Marque a prioridade', Icon: Star },
  { id: 'sort', label: 'Sorteie os times', Icon: Shuffle },
];

interface ActionCardProps {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  variant: 'primary' | 'secondary';
  onClick: () => void;
  disabled: boolean;
  pending: boolean;
  className?: string;
}

const PitchPattern = () => (
  <svg
    className={styles.pitch}
    viewBox="0 0 390 400"
    preserveAspectRatio="xMinYMin meet"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden="true"
    focusable="false"
    data-testid="home-pitch"
  >
    <circle cx="330" cy="190" r="130" vectorEffect="non-scaling-stroke" />
    <circle cx="330" cy="190" r="5" vectorEffect="non-scaling-stroke" />
    <path data-part="halfway-line" d="M330 0V400" vectorEffect="non-scaling-stroke" />
    <path data-part="penalty-box" d="M0 150H70V300H0" vectorEffect="non-scaling-stroke" />
  </svg>
);

const ActionCard = ({
  id,
  label,
  description,
  icon,
  variant,
  onClick,
  disabled,
  pending,
  className,
}: ActionCardProps) => (
  <button
    type="button"
    className={[variant === 'primary' ? styles.actionPrimary : styles.actionSecondary, className]
      .filter(Boolean)
      .join(' ')}
    data-variant={variant}
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    aria-describedby={`${id}-description`}
    aria-busy={pending}
    data-pending={pending}
  >
    <span className={styles.actionIcon} aria-hidden="true">
      {icon}
    </span>
    <span className={styles.actionText} aria-hidden="true">
      <span className={styles.actionTitle}>{label}</span>
      <span id={`${id}-description`} className={styles.actionDescription}>
        {description}
      </span>
    </span>
    {pending ? (
      <Loader2 className={styles.spinner} size={20} aria-hidden="true" />
    ) : (
      <ChevronRight className={styles.chevron} size={18} aria-hidden="true" />
    )}
  </button>
);

const HomePage = () => {
  const navigate = useNavigate();
  const createGame = useCreateGame();
  const createRoom = useCreateRoom();
  const isPending = createGame.isPending || createRoom.isPending;
  const actions = [createGame, createRoom];
  const leagueFlag = useFlag('league');
  const account = useAccount();
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // A visitor needs sign-in to use a league, so the card waits for the account answer.
  const showLeague = leagueFlag && account.visible;

  // The leagues pages open from the card below, so their code is fetched once the card shows.
  useEffect(() => {
    if (!showLeague) return;
    void import('../Leagues/LeaguesPage');
    void import('../League/LeaguePage');
  }, [showLeague]);
  const error = firstMutationError(actions);

  // Only the latest attempt may show an error: starting one action clears the other's.
  const handleStartGame = () => {
    clearOtherErrors(actions, createGame);
    createGame.mutate(undefined, { onSuccess: (gameId) => navigate(`/game/${gameId}`) });
  };

  const handleOpenWaitingRoom = () => {
    clearOtherErrors(actions, createRoom);
    createRoom.mutate(undefined, { onSuccess: (roomId) => navigate(`/waiting-room/${roomId}`) });
  };

  const handleOpenLeague = () => {
    if (account.user) {
      navigate('/leagues');
      return;
    }
    setIsSheetOpen(true);
  };

  const handleCloseSheet = () => setIsSheetOpen(false);

  return (
    <Layout className={styles.page}>
      <div className={styles.container}>
        <header className={styles.hero}>
          <PitchPattern />
          <div className={styles.topbar}>
            <div className={styles.brand}>
              <span className={styles.mark} aria-hidden="true">
                <Trophy size={20} />
              </span>
              <span className={styles.wordmark}>FutMeet</span>
            </div>
            <AccountMenu />
          </div>
          <h1 className={styles.headline}>
            Organize suas <span className={styles.headlineAccent}>peladas</span>
          </h1>
        </header>

        {error && <Alert variant="error">{getApiErrorMessage(error)}</Alert>}

        <div className={styles.actions}>
          <ActionCard
            id="home-start"
            label="Iniciar Partida"
            description="Monte os times agora, direto no celular."
            icon={<Play size={20} fill="currentColor" />}
            variant="primary"
            onClick={handleStartGame}
            disabled={isPending}
            pending={createGame.isPending}
          />
          <ActionCard
            id="home-room"
            label="Sala de Espera"
            description="Crie uma sala e compartilhe o link."
            icon={<Link2 size={20} />}
            variant="secondary"
            onClick={handleOpenWaitingRoom}
            disabled={isPending}
            pending={createRoom.isPending}
          />
          {showLeague && (
            <ActionCard
              id="home-league"
              label="Iniciar Liga"
              description="Pelada de toda semana, com histórico."
              icon={<Users size={20} />}
              variant="secondary"
              className={styles.actionWide}
              onClick={handleOpenLeague}
              disabled={false}
              pending={false}
            />
          )}
        </div>

        <p className={styles.srOnly} role="status">
          {isPending ? 'Criando...' : ''}
        </p>

        <section className={styles.how} aria-labelledby="home-how-title">
          <h2 id="home-how-title" className={styles.howTitle}>
            Como funciona
          </h2>
          <ol className={styles.steps} role="list">
            {STEPS.map(({ id, label, Icon }) => (
              <li key={id} className={styles.step}>
                <span className={styles.stepIcon} aria-hidden="true">
                  <Icon size={20} />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      <LeagueSignInSheet
        open={isSheetOpen}
        signInHref={account.signInHref}
        onClose={handleCloseSheet}
      />
    </Layout>
  );
};

export default HomePage;
