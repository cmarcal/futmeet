import { describe, it, expect } from 'vitest';
import { formatCost, formatDate, formatReais } from './formatDetails';

// Intl separates "R$" and the number with a no-break space in some runtimes; the code uses a plain one.
describe('formatReais', () => {
  it('drops the decimals of whole reais and keeps two otherwise', () => {
    expect(formatReais(12000)).toBe('R$ 120');
    expect(formatReais(1250)).toBe('R$ 12,50');
    expect(formatReais(5)).toBe('R$ 0,05');
    expect(formatReais(0)).toBe('R$ 0');
  });

  it('groups thousands the pt-BR way', () => {
    expect(formatReais(123456700)).toBe('R$ 1.234.567');
  });
});

describe('formatDate', () => {
  it('writes the date in Portuguese without shifting the day', () => {
    expect(formatDate('2026-12-05')).toBe('sábado, 5 de dezembro de 2026');
    expect(formatDate('2027-01-01')).toBe('sexta-feira, 1 de janeiro de 2027');
  });
});

describe('formatCost', () => {
  it('shows a total first and the per-player value after it', () => {
    expect(formatCost({ amountCents: 12000, type: 'total' }, 10)).toBe(
      'R$ 120 no total · R$ 12 por jogador (10 jogadores)'
    );
  });

  it('shows a per-player price first and the total after it', () => {
    expect(formatCost({ amountCents: 1500, type: 'per_player' }, 8)).toBe(
      'R$ 15 por jogador · R$ 120 no total (8 jogadores)'
    );
  });

  it('rounds the per-player value up to the cent', () => {
    expect(formatCost({ amountCents: 10000, type: 'total' }, 3)).toBe(
      'R$ 100 no total · R$ 33,34 por jogador (3 jogadores)'
    );
  });

  it('uses the singular for one player', () => {
    expect(formatCost({ amountCents: 1000, type: 'total' }, 1)).toContain('(1 jogador)');
  });

  it('shows only the typed value when there are no players', () => {
    expect(formatCost({ amountCents: 12000, type: 'total' }, 0)).toBe('R$ 120 no total');
    expect(formatCost({ amountCents: 1500, type: 'per_player' }, 0)).toBe('R$ 15 por jogador');
  });

  it('never uses payment wording', () => {
    const text = formatCost({ amountCents: 12000, type: 'total' }, 10);
    expect(text).not.toMatch(/pag|pix/i);
  });
});
