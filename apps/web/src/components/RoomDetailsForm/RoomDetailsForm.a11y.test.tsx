import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { RoomDetailsForm } from './RoomDetailsForm';

const EMPTY = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

describe('RoomDetailsForm accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(<RoomDetailsForm details={EMPTY} onSave={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations while showing field errors', async () => {
    const { container } = render(<RoomDetailsForm details={EMPTY} onSave={vi.fn()} />);
    await userEvent
      .setup()
      .type(screen.getByLabelText('Endereço ou link do mapa'), 'http://x.example.com');
    await userEvent.setup().click(screen.getByRole('button', { name: /salvar/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(await axe(container)).toHaveNoViolations();
  });
});
