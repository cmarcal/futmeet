import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PlayerStatistics } from './PlayerStatistics';
import styles from './PlayerStatistics.module.css';
import css from './PlayerStatistics.module.css?raw';
import type { Player } from '../../types';

const createPlayer = (id: string, priority: boolean): Player => ({
  id,
  name: `Player ${id}`,
  timestamp: new Date(),
  priority,
});

describe('PlayerStatistics', () => {
  it('should show the total and the priority counts', () => {
    render(<PlayerStatistics players={[createPlayer('1', true), createPlayer('2', false)]} />);
    expect(screen.getByText('Total').previousSibling).toHaveTextContent('2');
    expect(screen.getByText('Prioridade').previousSibling).toHaveTextContent('1');
  });

  it('should keep the priority icon decorative', () => {
    const { container } = render(<PlayerStatistics players={[]} />);
    const icon = container.querySelector(`.${styles.priorityIcon}`);
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).toHaveAttribute('stroke-width', '1.75');
    expect(icon).toHaveAttribute('width', '18');
  });

  it('should style the priority icon as an amber outline star on a light tint', () => {
    const block = css.slice(css.indexOf('.priorityIcon'), css.indexOf('.content'));
    expect(block).toContain('var(--color-priority-tint)');
    expect(block).toContain('var(--color-priority-ink)');
    expect(block).not.toMatch(/var\(--color-priority\)/);
  });
});
