import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayerInput } from './PlayerInput';
import css from './PlayerInput.module.css?raw';

describe('PlayerInput', () => {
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
});
