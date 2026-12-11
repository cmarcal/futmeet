import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { ScrollToTop } from './ScrollToTop';

const renderApp = () =>
  render(
    <MemoryRouter initialEntries={['/a']}>
      <ScrollToTop />
      <Link to="/b">to b</Link>
      <Link to="/b?tab=2">same page, other query</Link>
      <Routes>
        <Route path="/a" element={<p>page a</p>} />
        <Route path="/b" element={<p>page b</p>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  vi.mocked(window.scrollTo).mockClear();
});

describe('ScrollToTop', () => {
  it('scrolls to the top when the page first shows', () => {
    renderApp();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('scrolls to the top again when the route changes', async () => {
    const user = userEvent.setup();
    renderApp();
    vi.mocked(window.scrollTo).mockClear();
    await user.click(screen.getByRole('link', { name: 'to b' }));
    expect(screen.getByText('page b')).toBeVisible();
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('does not scroll when only the query changes', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole('link', { name: 'to b' }));
    vi.mocked(window.scrollTo).mockClear();
    await user.click(screen.getByRole('link', { name: 'same page, other query' }));
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('renders nothing', () => {
    const { container } = render(
      <MemoryRouter>
        <ScrollToTop />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
