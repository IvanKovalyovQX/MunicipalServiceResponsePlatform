import type { ReactNode } from 'react';
import styles from './ui.module.css';

export interface AppHeaderProps {
  /** The application name, as text or a link to the first page. */
  readonly name: ReactNode;
  readonly children?: ReactNode;
}

export function AppHeader({ name, children }: AppHeaderProps) {
  return (
    <header className={styles.header}>
      <span className={styles.brand}>{name}</span>
      {children}
    </header>
  );
}

/** Links in the header: a navigation landmark when it has a label. */
export function HeaderLinks({ label, children }: { label?: string; children: ReactNode }) {
  if (!label) return <div className={styles.headerLinks}>{children}</div>;
  return (
    <nav className={styles.headerLinks} aria-label={label}>
      {children}
    </nav>
  );
}
