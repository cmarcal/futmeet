import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayerInput } from './PlayerInput';
import css from './PlayerInput.module.css?raw';

describe('PlayerInput', () => {
  it('should show the submit label and keep the accessible name', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();
    render(<PlayerInput onSubmit={handleSubmit} submitLabel="Entrar na lista" />);
    const button = screen.getByRole('button', { name: 'Adicionar jogador' });
    expect(button).toHaveTextContent('Entrar na lista');
    await user.type(screen.getByLabelText('Nome do jogador'), 'Marina Souza');
    await user.click(button);
    await waitFor(() => expect(handleSubmit).toHaveBeenCalledWith('Marina Souza'));
  });

  it('should show only the plus icon without a submit label', () => {
    render(<PlayerInput onSubmit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Adicionar jogador' })).toHaveTextContent('');
  });

  it('should let the labelled button grow past a square', () => {
    expect(css).toMatch(/[.]submitButtonLabeled [{][^}]*width: auto/);
  });

  it('should render input and button', () => {
    const handleSubmit = vi.fn();
    render(<PlayerInput onSubmit={handleSubmit} />);
    expect(screen.getByLabelText('Nome do jogador')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /adicionar jogador/i })).toBeInTheDocument();
  });

  it('should call onSubmit with player name when form is submitted', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    await user.type(screen.getByLabelText('Nome do jogador'), 'John Doe');
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith('John Doe');
    });
  });

  it('should clear input after successful submission', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    const input = screen.getByLabelText('Nome do jogador');
    await user.type(input, 'John Doe');
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(input).toHaveValue('');
    });
  });

  it('should submit form when Enter key is pressed', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    const input = screen.getByLabelText('Nome do jogador');
    await user.type(input, 'John Doe{Enter}');

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith('John Doe');
    });
  });

  it('should show validation error for empty name', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(screen.getByText(/nome é obrigatório/i)).toBeInTheDocument();
    });
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('should show validation error for name with only whitespace', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    await user.type(screen.getByLabelText('Nome do jogador'), '   ');
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(screen.getByText(/nome é obrigatório/i)).toBeInTheDocument();
    });
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('should be disabled when disabled prop is true', () => {
    const handleSubmit = vi.fn();
    render(<PlayerInput onSubmit={handleSubmit} disabled />);
    expect(screen.getByLabelText('Nome do jogador')).toBeDisabled();
    expect(screen.getByRole('button', { name: /adicionar jogador/i })).toBeDisabled();
  });

  it('should use custom placeholder', () => {
    const handleSubmit = vi.fn();
    render(<PlayerInput onSubmit={handleSubmit} placeholder="Enter name here" />);
    expect(screen.getByPlaceholderText('Enter name here')).toBeInTheDocument();
  });

  it('should reject name with < or > (XSS defense-in-depth)', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    await user.type(screen.getByLabelText('Nome do jogador'), '<script>alert(1)</script>');
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(screen.getByText(/não pode conter os caracteres/i)).toBeInTheDocument();
    });
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('should keep focus in the input after adding so several names can be typed with Enter', async () => {
    const handleSubmit = vi.fn();
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={handleSubmit} />);
    const input = screen.getByLabelText('Nome do jogador');
    await user.type(input, 'Ana{Enter}Bia{Enter}Caio{Enter}');

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledTimes(3);
    });
    expect(handleSubmit.mock.calls.map((call) => call[0])).toEqual(['Ana', 'Bia', 'Caio']);
    expect(input).toHaveFocus();
    expect(input).toHaveValue('');
  });

  it('should keep focus in the input after a button add', async () => {
    const user = userEvent.setup();

    render(<PlayerInput onSubmit={vi.fn()} />);
    const input = screen.getByLabelText('Nome do jogador');
    await user.type(input, 'Ana');
    await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));

    await waitFor(() => {
      expect(input).toHaveFocus();
    });
  });

  it('makes the add button a square as tall as the input and keeps it on top of the error', () => {
    expect(css).toMatch(
      /[.]submitButton [{][^]*width: var[(]--size-touch-lg[)][^]*height: var[(]--size-touch-lg[)]/
    );
    expect(css).toMatch(/[.]form [{][^]*align-items: flex-start/);
  });

  describe('position', () => {
    it('should show a visible Posição label with the opcional caption', () => {
      render(<PlayerInput onSubmit={vi.fn()} />);
      expect(screen.getByText('Posição')).toBeVisible();
      expect(screen.getByText('opcional')).toBeVisible();
      expect(screen.getByRole('radiogroup', { name: /Posição/ })).toBeInTheDocument();
    });

    it('should have no position selected by default and submit without one', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<PlayerInput onSubmit={handleSubmit} />);
      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).toHaveAttribute('aria-checked', 'false');
      }
      await user.type(screen.getByLabelText('Nome do jogador'), 'Ana{Enter}');
      await waitFor(() => expect(handleSubmit).toHaveBeenCalledWith('Ana'));
    });

    it('should submit the chosen position with the name', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<PlayerInput onSubmit={handleSubmit} />);
      await user.click(screen.getByRole('radio', { name: 'Ataque' }));
      await user.type(screen.getByLabelText('Nome do jogador'), 'Ana');
      await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));
      await waitFor(() => expect(handleSubmit).toHaveBeenCalledWith('Ana', 'attacker'));
    });

    it('should reset the selector to none after each add', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<PlayerInput onSubmit={handleSubmit} />);
      await user.click(screen.getByRole('radio', { name: 'Defesa' }));
      await user.type(screen.getByLabelText('Nome do jogador'), 'Ana{Enter}');
      await waitFor(() => expect(handleSubmit).toHaveBeenCalledWith('Ana', 'defender'));
      expect(screen.getByRole('radio', { name: 'Defesa' })).toHaveAttribute(
        'aria-checked',
        'false'
      );
      await user.type(screen.getByLabelText('Nome do jogador'), 'Bia{Enter}');
      await waitFor(() => expect(handleSubmit).toHaveBeenLastCalledWith('Bia'));
    });

    it('should keep the position when the name is invalid', async () => {
      const user = userEvent.setup();
      render(<PlayerInput onSubmit={vi.fn()} />);
      await user.click(screen.getByRole('radio', { name: 'Meio' }));
      await user.click(screen.getByRole('button', { name: /adicionar jogador/i }));
      await waitFor(() => expect(screen.getByText(/nome é obrigatório/i)).toBeInTheDocument());
      expect(screen.getByRole('radio', { name: 'Meio' })).toHaveAttribute('aria-checked', 'true');
    });

    it('should disable the selector with the form', () => {
      render(<PlayerInput onSubmit={vi.fn()} disabled />);
      for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    });

    it('should put the position on its own row under the name', () => {
      expect(css).toMatch(/[.]roleRow [{][^}]*display: flex/);
      expect(css).toMatch(/[.]form [{][^}]*flex-direction: column/);
    });
  });

  describe('hideRole', () => {
    it('shows the Posição row by default', () => {
      render(<PlayerInput onSubmit={vi.fn()} />);
      expect(screen.getByText('Posição')).toBeInTheDocument();
    });

    it('hides the Posição row and submits the name only', async () => {
      const handleSubmit = vi.fn();
      const user = userEvent.setup();
      render(<PlayerInput onSubmit={handleSubmit} hideRole />);
      expect(screen.queryByText('Posição')).not.toBeInTheDocument();
      expect(screen.queryAllByRole('radio')).toHaveLength(0);
      await user.type(screen.getByLabelText('Nome do jogador'), 'Ana{Enter}');
      await waitFor(() => expect(handleSubmit).toHaveBeenCalledWith('Ana'));
      expect(handleSubmit.mock.calls[0]).toHaveLength(1);
    });
  });

  it('shows a custom message for an empty name', async () => {
    const user = userEvent.setup();
    render(<PlayerInput onSubmit={vi.fn()} requiredMessage="Digite o nome do jogador." />);
    await user.click(screen.getByRole('button', { name: 'Adicionar jogador' }));
    expect(await screen.findByText('Digite o nome do jogador.')).toBeInTheDocument();
  });
});
