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
  it('shows the price per player and nothing else', () => {
    expect(formatCost(1200)).toBe('R$ 12 por jogador');
    expect(formatCost(1250)).toBe('R$ 12,50 por jogador');
    expect(formatCost(0)).toBe('R$ 0 por jogador');
  });

  it('never uses payment wording', () => {
    expect(formatCost(1200)).not.toMatch(/pag|pix|total/i);
  });
});
