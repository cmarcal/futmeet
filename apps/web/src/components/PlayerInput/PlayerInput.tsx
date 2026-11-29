import React, { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { Input } from '../Input';
import { Button } from '../Button';
import { addPlayerSchema, type AddPlayerInput } from '../../schemas/playerSchemas';
import styles from './PlayerInput.module.css';

export interface PlayerInputProps {
  onSubmit: (name: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export const PlayerInput = ({
  onSubmit,
  disabled = false,
  placeholder = 'Digite o nome do jogador',
}: PlayerInputProps) => {
  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<AddPlayerInput>({
    resolver: zodResolver(addPlayerSchema),
    defaultValues: {
      name: '',
    },
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const { ref: registerRef, ...nameField } = register('name');

  const handleFormSubmit = (data: AddPlayerInput) => {
    onSubmit(data.name);
    reset();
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
        className={styles.submitButton}
        aria-label="Adicionar jogador"
      >
        <Plus size={20} aria-hidden="true" />
      </Button>
    </form>
  );
};
