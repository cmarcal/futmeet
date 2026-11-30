import { useNavigate } from 'react-router-dom';
import { ChevronRight, Link2, Loader2, Play, Shuffle, Star, Trophy, UserPlus } from 'lucide-react';
import { Layout } from '../../components/Layout';
import { Alert } from '../../components/Alert';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { useCreateRoom } from '../../hooks/api/roomHooks';
import { clearOtherErrors, firstMutationError } from '../../hooks/api/mutationErrors';
import { getApiErrorMessage } from '../../utils/apiErrors';
import styles from './HomePage.module.css';

const STEPS = [
  { id: 'players', label: 'Adicione os jogadores', Icon: UserPlus, isPriority: false },
  { id: 'priority', label: 'Marque a prioridade', Icon: Star, isPriority: true },
  { id: 'sort', label: 'Sorteie os times', Icon: Shuffle, isPriority: false },
];

interface ActionCardProps {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  pending: boolean;
}

const PitchPattern = () => (
  <svg
    className={styles.pitch}
    viewBox="0 0 360 180"
    preserveAspectRatio="xMidYMid slice"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden="true"
    focusable="false"
    data-testid="home-pitch"
  >
    <path d="M180 0V24M180 156V180" vectorEffect="non-scaling-stroke" />
    <path
      d="M-2 46H54V134H-2M-2 70H24V110H-2M54 68A24 24 0 0 1 54 112"
      vectorEffect="non-scaling-stroke"
    />
    <path
      d="M362 46H306V134H362M362 70H336V110H362M306 68A24 24 0 0 0 306 112"
      vectorEffect="non-scaling-stroke"
    />
    <circle cx="40" cy="90" r="1.5" />
    <circle cx="320" cy="90" r="1.5" />
  </svg>
);

const ActionCard = ({
  id,
  label,
  description,
  icon,
  onClick,
  disabled,
  pending,
}: ActionCardProps) => (
  <button
    type="button"
    className={styles.action}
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
      <ChevronRight className={styles.chevron} size={20} aria-hidden="true" />
    )}
  </button>
);

const HomePage = () => {
  const navigate = useNavigate();
  const createGame = useCreateGame();
  const createRoom = useCreateRoom();
  const isPending = createGame.isPending || createRoom.isPending;
  const actions = [createGame, createRoom];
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

  return (
    <Layout>
      <div className={styles.container}>
        <header className={styles.hero}>
          <PitchPattern />
          <span className={styles.mark} aria-hidden="true">
            <Trophy size={24} />
          </span>
          <h1 className={styles.title}>FutMeet</h1>
          <p className={styles.subtitle}>Organize suas peladas</p>
        </header>

        {error && <Alert variant="error">{getApiErrorMessage(error)}</Alert>}

        <div className={styles.actions}>
          <ActionCard
            id="home-start"
            label="Iniciar Partida"
            description="Monte os times agora, direto no celular."
            icon={<Play size={24} />}
            onClick={handleStartGame}
            disabled={isPending}
            pending={createGame.isPending}
          />
          <ActionCard
            id="home-room"
            label="Sala de Espera"
            description="Crie uma sala e compartilhe o link com o grupo."
            icon={<Link2 size={24} />}
            onClick={handleOpenWaitingRoom}
            disabled={isPending}
            pending={createRoom.isPending}
          />
        </div>

        <p className={styles.srOnly} role="status">
          {isPending ? 'Criando...' : ''}
        </p>

        <section className={styles.how} aria-labelledby="home-how-title">
          <h2 id="home-how-title" className={styles.howTitle}>
            Como funciona
          </h2>
          <ol className={styles.steps} role="list">
            {STEPS.map(({ id, label, Icon, isPriority }) => (
              <li key={id} className={styles.step}>
                <span
                  className={isPriority ? styles.stepIconPriority : styles.stepIcon}
                  aria-hidden="true"
                >
                  <Icon size={20} />
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Layout>
  );
};

export default HomePage;
