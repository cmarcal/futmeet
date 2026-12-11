import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Starts every page at the top: the router keeps the scroll of the page it came from. */
export const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};
