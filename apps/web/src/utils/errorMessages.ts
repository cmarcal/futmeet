export const ERROR_MESSAGES = {
  STORAGE_ERROR: 'Não foi possível salvar seus dados. Tente novamente.',
  VALIDATION_ERROR: 'Verifique suas informações e tente novamente.',
  UNKNOWN_ERROR: 'Algo deu errado. Atualize a página.',
  GAME_NOT_FOUND: 'Esta sessão de jogo não foi encontrada.',
  ROOM_NOT_FOUND: 'Esta sala de espera não foi encontrada.',
  ROOM_ALREADY_STARTED: 'O jogo já está começando.',
  PAGE_NOT_FOUND: 'Esta página não existe ou foi removida.',
  D1_QUOTA_EXCEEDED:
    'O serviço atingiu o limite de uso diário e está indisponível por enquanto. Tente novamente mais tarde.',
  SERVICE_UNAVAILABLE: 'O serviço está temporariamente indisponível. Tente novamente em instantes.',
  NETWORK_ERROR: 'Ocorreu um erro de conexão. Verifique sua conexão.',
} as const;

export type ErrorMessageKey = keyof typeof ERROR_MESSAGES;

export const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    if (
      error.message.toLowerCase().includes('storage') ||
      error.message.toLowerCase().includes('quota')
    ) {
      return ERROR_MESSAGES.STORAGE_ERROR;
    }
    if (
      error.message.toLowerCase().includes('network') ||
      error.message.toLowerCase().includes('fetch')
    ) {
      return ERROR_MESSAGES.NETWORK_ERROR;
    }
  }
  return ERROR_MESSAGES.UNKNOWN_ERROR;
};
