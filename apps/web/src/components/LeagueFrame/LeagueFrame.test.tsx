import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LeagueFrame, BodySkeleton } from './LeagueFrame';

const renderFrame = (props: Partial<Parameters<typeof LeagueFrame>[0]> = {}) =>
  render(
    <MemoryRouter>
      <LeagueFrame title="Pelada" subtitle="Sub" {...props}>
        <p>conteúdo</p>
      </LeagueFrame>
    </MemoryRouter>
  );

describe('LeagueFrame', () => {
  it('renders the title, subtitle and children with the leagues list as the default back link', () => {
    renderFrame();
    expect(screen.getByRole('heading', { level: 1, name: 'Pelada' })).toBeInTheDocument();
    expect(screen.getByText('Sub')).toBeInTheDocument();
    expect(screen.getByText('conteúdo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar para Minhas ligas' })).toHaveAttribute(
      'href',
      '/leagues'
    );
  });

  it('accepts a custom back link', () => {
    renderFrame({ backTo: '/leagues/l1', backText: 'Pelada' });
    expect(screen.getByRole('link', { name: 'Voltar para Pelada' })).toHaveAttribute(
      'href',
      '/leagues/l1'
    );
  });

  it('shows no heading while the title loads', () => {
    renderFrame({ title: null });
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('renders a busy status placeholder', () => {
    render(<BodySkeleton />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });
});
