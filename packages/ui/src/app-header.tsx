import type { ReactNode } from 'react';
import { Icon } from './icon.tsx';
import styles from './ui.module.css';

export interface AppHeaderProps {
  /** The application name, as text or a link to the first page. */
  readonly name: ReactNode;
  readonly children?: ReactNode;
  /**
   * For a header with the language first and few links: on a phone the language stands beside the
   * name, and the links are words without icons.
   */
  readonly compact?: boolean;
}

export function AppHeader({ name, compact = false, children }: AppHeaderProps) {
  return (
    <header className={`${styles.header} ${compact ? styles.compact : ''}`}>
      <span className={styles.brand}>{name}</span>
      {children}
    </header>
  );
}

/** The name with the mark, for the link to the first page. */
export const AppName = ({ children }: { children: ReactNode }) => (
  <>
    <span className={styles.mark}>
      <Icon name="pin" />
    </span>
    {children}
  </>
);

/** Links in the header: a navigation landmark when it has a label. */
export function HeaderLinks({ label, children }: { label?: string; children: ReactNode }) {
  if (!label) return <div className={styles.headerLinks}>{children}</div>;
  return (
    <nav className={styles.headerLinks} aria-label={label}>
      {children}
    </nav>
  );
}
