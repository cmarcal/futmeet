import { useNavigate } from 'react-router-dom';
import { Layout } from '../../components/Layout';
import { Button } from '../../components/Button';
import { Alert } from '../../components/Alert';
import { useCreateGame } from '../../hooks/api/gameHooks';
import { useCreateRoom } from '../../hooks/api/roomHooks';
import { getApiErrorMessage } from '../../utils/apiErrors';
import styles from './HomePage.module.css';

const HomePage = () => {
  const navigate = useNavigate();
  const createGame = useCreateGame();
  const createRoom = useCreateRoom();
  const isPending = createGame.isPending || createRoom.isPending;
  const error = createGame.error ?? createRoom.error;

  const handleStartGame = () => {
    createGame.mutate(undefined, { onSuccess: (gameId) => navigate(`/game/${gameId}`) });
  };

  const handleOpenWaitingRoom = () => {
    createRoom.mutate(undefined, { onSuccess: (roomId) => navigate(`/waiting-room/${roomId}`) });
  };

  return (
    <Layout>
      <div className={styles.container}>
        <h1 className={styles.title}>FutMeet</h1>
        <p className={styles.subtitle}>Organize suas peladas</p>
        {error && <Alert variant="error">{getApiErrorMessage(error)}</Alert>}
        <Button variant="primary" size="large" onClick={handleStartGame} disabled={isPending}>
          Iniciar Partida
        </Button>
        <button
          type="button"
          className={styles.waitingRoomLink}
          onClick={handleOpenWaitingRoom}
          disabled={isPending}
          aria-label="Sala de Espera"
        >
          ⏳ Sala de Espera
        </button>
      </div>
    </Layout>
  );
};

export default HomePage;
