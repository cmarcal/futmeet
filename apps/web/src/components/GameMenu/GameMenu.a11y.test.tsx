import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { GameMenu } from './GameMenu';

describe('GameMenu accessibility', () => {
  it('should have no violations when closed', async () => {
    const { container } = render(<GameMenu onNewGame={vi.fn()} onGoHome={vi.fn()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations when open', async () => {
    const { container } = render(<GameMenu onNewGame={vi.fn()} onGoHome={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mais opções' }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
