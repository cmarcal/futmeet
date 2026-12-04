import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoomDetailsForm } from './RoomDetailsForm';
import { ApiError } from '../../api/client';
import type { RoomDetails } from '../../types';
import css from './RoomDetailsForm.module.css?raw';

const EMPTY: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const NULL_BODY = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

const renderForm = (props: Partial<React.ComponentProps<typeof RoomDetailsForm>> = {}) => {
  const onSave = vi.fn();
  render(<RoomDetailsForm details={EMPTY} onSave={onSave} {...props} />);
  return { onSave };
};

const field = (label: string) => screen.getByLabelText(label);

describe('RoomDetailsForm', () => {
  it('renders every field and both buttons', () => {
    renderForm();
    for (const label of [
      'Data',
      'Horário',
      'Local',
      'Endereço ou link do mapa',
      'Valor por jogador (R$)',
      'Vagas',
    ]) {
      expect(field(label)).toBeInTheDocument();
    }
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar detalhes da partida' })).toHaveTextContent(
      'Salvar'
    );
    expect(screen.getByRole('button', { name: 'Limpar detalhes da partida' })).toHaveTextContent(
      'Limpar'
    );
  });

  it('starts from the saved details, with the price per player in reais', () => {
    renderForm({
      details: {
        date: '2026-12-05',
        time: '19:30',
        placeName: 'Quadra',
        mapUrl: 'https://maps.example.com',
        costPerPlayerCents: 1250,
        maxPlayers: 12,
      },
    });
    expect(field('Data')).toHaveValue('2026-12-05');
    expect(field('Horário')).toHaveValue('19:30');
    expect(field('Local')).toHaveValue('Quadra');
    expect(field('Endereço ou link do mapa')).toHaveValue('https://maps.example.com');
    expect(field('Valor por jogador (R$)')).toHaveValue('12,50');
    expect(field('Vagas')).toHaveValue('12');
  });

  it('sends null for every empty field', async () => {
    const { onSave } = renderForm();
    await userEvent.setup().click(screen.getByRole('button', { name: /salvar/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(NULL_BODY));
  });

  it('sends the typed values with the price per player in cents', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    fireEvent.change(field('Data'), { target: { value: '2026-12-05' } });
    fireEvent.change(field('Horário'), { target: { value: '19:30' } });
    await user.type(field('Local'), 'Quadra do Parque');
    await user.type(field('Endereço ou link do mapa'), 'https://maps.example.com/q');
    await user.type(field('Valor por jogador (R$)'), '12,50');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({
        date: '2026-12-05',
        time: '19:30',
        placeName: 'Quadra do Parque',
        mapUrl: 'https://maps.example.com/q',
        costPerPlayerCents: 1250,
        maxPlayers: null,
      })
    );
  });

  it('sends vagas as a number and null when it is cleared', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm({ details: { ...EMPTY, maxPlayers: 10 } });
    await user.clear(field('Vagas'));
    await user.type(field('Vagas'), '14');
    await user.click(screen.getByRole('button', { name: /salvar/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...NULL_BODY, maxPlayers: 14 }));

    await user.clear(field('Vagas'));
    await user.click(screen.getByRole('button', { name: /salvar/i }));
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(NULL_BODY));
  });

  it.each(['1', '101', 'abc'])('shows an error for vagas "%s" and does not save', async (text) => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    await user.type(field('Vagas'), text);
    await user.click(screen.getByRole('button', { name: /salvar/i }));
    expect(await screen.findByText('Vagas deve ser um número de 2 a 100.')).toBeVisible();
    expect(field('Vagas')).toHaveAttribute('aria-invalid', 'true');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('sends a free-text address as typed', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    await user.type(field('Endereço ou link do mapa'), 'Rua das Flores, 123');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ ...NULL_BODY, mapUrl: 'Rua das Flores, 123' })
    );
  });

  it('allows a partial set: only the place', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    await user.type(field('Local'), 'Quadra');
    await user.click(screen.getByRole('button', { name: /salvar/i }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...NULL_BODY, placeName: 'Quadra' }));
  });

  it('shows Portuguese errors and does not send an invalid form', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    await user.type(field('Endereço ou link do mapa'), 'http://maps.example.com');
    await user.type(field('Valor por jogador (R$)'), 'abc');
    await user.click(field('Local'));
    await user.paste('a'.repeat(101));
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    expect(
      await screen.findByText('Use um endereço ou um link https:// com até 500 caracteres.')
    ).toBeVisible();
    expect(screen.getByText('Valor inválido. Use reais, por exemplo 12 ou 12,50.')).toBeVisible();
    expect(screen.getByText('O local deve ter de 1 a 100 caracteres.')).toBeVisible();
    expect(field('Endereço ou link do mapa')).toHaveAttribute('aria-invalid', 'true');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('rejects a negative price', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm();
    await user.type(field('Valor por jogador (R$)'), '-5');
    await user.click(screen.getByRole('button', { name: /salvar/i }));
    expect(await screen.findByText(/Valor inválido/)).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('clears the fields and sends all-null details', async () => {
    const user = userEvent.setup();
    const { onSave } = renderForm({
      details: { ...EMPTY, placeName: 'Quadra', costPerPlayerCents: 1200, maxPlayers: null },
    });
    await user.click(screen.getByRole('button', { name: 'Limpar detalhes da partida' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(NULL_BODY));
    expect(field('Local')).toHaveValue('');
    expect(field('Valor por jogador (R$)')).toHaveValue('');
  });

  it('shows the error of the last save', () => {
    renderForm({ error: new ApiError(400, 'VALIDATION_ERROR', 'bad') });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('disables both buttons while saving', () => {
    renderForm({ isSaving: true });
    expect(screen.getByRole('button', { name: /salvar/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /limpar/i })).toBeDisabled();
  });

  it('styles with tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/var\(--palette-/);
    expect(css).not.toMatch(/--color-priority/);
  });
});
