import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PageNotFound } from './PageNotFound';
import { ERROR_MESSAGES } from '../../utils/errorMessages';

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/nowhere']}>
      <Routes>
        <Route path="/" element={<div>Home page</div>} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </MemoryRouter>
  );

describe('PageNotFound', () => {
  it('shows the title as the page heading', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeVisible();
  });

  it('shows the not found message', () => {
    renderPage();
    expect(screen.getByText(ERROR_MESSAGES.PAGE_NOT_FOUND)).toBeVisible();
  });

  it('shows the 404 code without announcing it twice', () => {
    renderPage();
    const code = screen.getByText('404');
    expect(code).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the brand name', () => {
    renderPage();
    expect(screen.getByText('FutMeet')).toBeVisible();
  });

  it('hides the pitch illustration from assistive tech', () => {
    const { container } = renderPage();
    const illustration = container.querySelector('svg[data-illustration]');
    expect(illustration).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws the lower half of the pitch with its own tone', () => {
    const { container } = renderPage();
    expect(container.querySelector('[data-pitch-lower]')).toBeInTheDocument();
  });

  it('draws the ball with a center panel and five seams', () => {
    const { container } = renderPage();
    expect(container.querySelectorAll('[data-ball-panel]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-ball-seam]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-ball-rim]')).toHaveLength(5);
  });

  it('keeps the field decoration out of the accessibility tree', () => {
    const { container } = renderPage();
    const decoration = container.querySelector('[data-field-decoration]');
    expect(decoration).toHaveAttribute('aria-hidden', 'true');
  });

  it('renders a main landmark', () => {
    renderPage();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('makes the button focusable', async () => {
    renderPage();
    await userEvent.tab();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Voltar ao início' })).toHaveFocus();
  });

  it('goes to the home page on click', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao início' }));
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });

  it('goes to the home page with the keyboard', async () => {
    renderPage();
    screen.getByRole('button', { name: 'Voltar ao início' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Home page')).toBeInTheDocument();
  });
});
