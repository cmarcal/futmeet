import React, { useId, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { Input } from '../Input';
import { Button } from '../Button';
import { RoleSelector } from '../RoleSelector';
import type { PlayerRole } from '../../types';
import {
  addPlayerSchema,
  createAddPlayerSchema,
  type AddPlayerInput,
} from '../../schemas/playerSchemas';
import styles from './PlayerInput.module.css';

export interface PlayerInputProps {
  onSubmit: (name: string, role?: PlayerRole) => void;
  disabled?: boolean;
  placeholder?: string;
  /** Visible text on the submit button. The accessible name stays "Adicionar jogador". */
  submitLabel?: string;
  /** Hides the Posição row; onSubmit then receives the name only. */
  hideRole?: boolean;
  /** Text shown for an empty name. */
  requiredMessage?: string;
}

export const PlayerInput = ({
  onSubmit,
  disabled = false,
  placeholder = 'Digite o nome do jogador',
  submitLabel,
  hideRole = false,
  requiredMessage,
}: PlayerInputProps) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AddPlayerInput>({
    resolver: zodResolver(
      requiredMessage ? createAddPlayerSchema(requiredMessage) : addPlayerSchema
    ),
    defaultValues: {
      name: '',
    },
  });

  const [role, setRole] = useState<PlayerRole | null>(null);
  const roleLabelId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { ref: registerRef, ...nameField } = register('name');

  const handleFormSubmit = (data: AddPlayerInput) => {
    if (hideRole) onSubmit(data.name);
    else if (role) onSubmit(data.name, role);
    else onSubmit(data.name);
    reset();
    setRole(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(handleFormSubmit)();
    }
  };

  return (
    <form onSubmit={handleSubmit(handleFormSubmit)} className={styles.form} noValidate>
      <div className={styles.row}>
        <div className={styles.inputWrapper}>
          <Input
            {...nameField}
            ref={(node) => {
              registerRef(node);
              inputRef.current = node;
            }}
            placeholder={placeholder}
            disabled={disabled}
            error={!!errors.name}
            errorMessage={errors.name?.message}
            onKeyDown={handleKeyDown}
            aria-label="Nome do jogador"
            autoComplete="off"
            className={styles.input}
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          size="medium"
          disabled={disabled}
          className={
            submitLabel
              ? `${styles.submitButton} ${styles.submitButtonLabeled}`
              : styles.submitButton
          }
          aria-label="Adicionar jogador"
        >
          {submitLabel ? (
            <span className={styles.submitLabel}>{submitLabel}</span>
          ) : (
            <Plus size={20} aria-hidden="true" />
          )}
        </Button>
      </div>
      {!hideRole && (
        <div className={styles.roleRow}>
          <span id={roleLabelId} className={styles.roleLabel}>
            <span className={styles.roleTitle}>Posição</span>
            <span className={styles.roleHint}>opcional</span>
          </span>
          <RoleSelector
            variant="compact"
            value={role}
            onChange={setRole}
            labelledBy={roleLabelId}
            disabled={disabled}
          />
        </div>
      )}
    </form>
  );
};
