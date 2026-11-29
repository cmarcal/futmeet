import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ToastProvider, useToast } from './ToastProvider';

const Trigger = () => {
  const { showToast } = useToast();
  return (
    <button
      type="button"
      onClick={() => showToast({ message: 'Jogador removido', actionLabel: 'Desfazer' })}
    >
      abrir
    </button>
  );
};

describe('Toast accessibility', () => {
  it('has no violations empty or with a toast and an action', async () => {
    const { container } = render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(screen.getByText('abrir'));
    expect(await axe(container)).toHaveNoViolations();
  });
});
