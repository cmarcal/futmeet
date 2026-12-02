import { useForm } from 'react-hook-form';
import type { RoomDetailsBody } from '@futmeet/shared/schemas';
import { Input } from '../Input';
import { Button } from '../Button';
import { Alert } from '../Alert';
import {
  EMPTY_DETAILS_BODY,
  EMPTY_DETAILS_FORM,
  detailsToForm,
  formToBody,
  roomDetailsResolver,
  type RoomDetailsFormValues,
} from '../../schemas/roomDetailsForm';
import { getApiErrorMessage } from '../../utils/apiErrors';
import type { RoomDetails } from '../../types';
import styles from './RoomDetailsForm.module.css';

export interface RoomDetailsFormProps {
  /** The saved details, used as the starting values. */
  details: RoomDetails;
  /** Receives the body to send; empty inputs are already null. */
  onSave: (body: RoomDetailsBody) => void | Promise<void>;
  isSaving?: boolean;
  /** Error from the last save, shown above the buttons. */
  error?: Error | null;
}

export const RoomDetailsForm = ({
  details,
  onSave,
  isSaving = false,
  error = null,
}: RoomDetailsFormProps) => {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RoomDetailsFormValues>({
    resolver: roomDetailsResolver,
    defaultValues: detailsToForm(details),
  });

  const handleSave = async (values: RoomDetailsFormValues) => {
    await onSave(formToBody(values));
  };

  const handleClear = async () => {
    reset(EMPTY_DETAILS_FORM);
    await onSave(EMPTY_DETAILS_BODY);
  };

  return (
    <form
      onSubmit={handleSubmit(handleSave)}
      className={styles.form}
      noValidate
      aria-label="Detalhes da partida"
    >
      {error && <Alert variant="error">{getApiErrorMessage(error)}</Alert>}

      <div className={styles.row}>
        <div className={styles.field}>
          <label htmlFor="details-date" className={styles.label}>
            Data
          </label>
          <Input
            id="details-date"
            type="date"
            error={!!errors.date}
            errorMessage={errors.date?.message}
            {...register('date')}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="details-time" className={styles.label}>
            Horário
          </label>
          <Input
            id="details-time"
            type="time"
            error={!!errors.time}
            errorMessage={errors.time?.message}
            {...register('time')}
          />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="details-place" className={styles.label}>
          Local
        </label>
        <Input
          id="details-place"
          type="text"
          placeholder="Quadra do Parque"
          autoComplete="off"
          error={!!errors.placeName}
          errorMessage={errors.placeName?.message}
          {...register('placeName')}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="details-map" className={styles.label}>
          Endereço ou link do mapa
        </label>
        <Input
          id="details-map"
          type="text"
          placeholder="Rua, número ou https://maps.google.com/..."
          autoComplete="off"
          error={!!errors.mapUrl}
          errorMessage={errors.mapUrl?.message}
          {...register('mapUrl')}
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="details-cost" className={styles.label}>
          Valor (R$)
        </label>
        <Input
          id="details-cost"
          type="text"
          inputMode="decimal"
          placeholder="120"
          autoComplete="off"
          error={!!errors.costAmount}
          errorMessage={errors.costAmount?.message}
          {...register('costAmount')}
        />
        <fieldset className={styles.choice}>
          <legend className={styles.legend}>O valor informado é</legend>
          <label className={styles.option}>
            <input type="radio" value="total" {...register('costType')} />
            <span>Total da partida</span>
          </label>
          <label className={styles.option}>
            <input type="radio" value="per_player" {...register('costType')} />
            <span>Por jogador</span>
          </label>
        </fieldset>
      </div>

      <div className={styles.actions}>
        <Button
          type="button"
          variant="secondary"
          size="medium"
          onClick={handleClear}
          disabled={isSaving}
          aria-label="Limpar detalhes da partida"
        >
          Limpar
        </Button>
        <Button
          type="submit"
          variant="primary"
          size="medium"
          disabled={isSaving}
          aria-label="Salvar detalhes da partida"
        >
          Salvar
        </Button>
      </div>
    </form>
  );
};
