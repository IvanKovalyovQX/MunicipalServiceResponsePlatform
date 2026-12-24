import type { ReactNode } from 'react';
import styles from './ui.module.css';

export function AppHeader({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <header className={styles.header}>
      <span className={styles.brand}>{name}</span>
      {children}
    </header>
  );
}
