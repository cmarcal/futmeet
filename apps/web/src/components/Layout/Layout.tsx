import { SkipLink } from '../SkipLink';
import styles from './Layout.module.css';

export type LayoutWidth = 'narrow' | 'default' | 'wide';

export interface LayoutProps {
  children: React.ReactNode;
  className?: string;
  /** Max width of the centered column: 600, 800 or 1200 px. */
  width?: LayoutWidth;
}

export const Layout = ({ children, className = '', width = 'default' }: LayoutProps) => {
  const containerClasses = [styles.container, className].filter(Boolean).join(' ');

  return (
    <div className={containerClasses}>
      <SkipLink />
      <main id="main-content" className={`${styles.content} ${styles[width]}`}>
        {children}
      </main>
    </div>
  );
};
