import type { ReactNode } from 'react';
import styles from './ui.module.css';

export interface LinkListProps {
  readonly label: string;
  /** `link` is an anchor or a router link. The current one has `aria-current`. */
  readonly items: readonly { readonly id: string; readonly link: ReactNode }[];
}

export function LinkList({ label, items }: LinkListProps) {
  return (
    <nav aria-label={label}>
      <ul className={styles.list}>
        {items.map(({ id, link }) => (
          <li key={id}>{link}</li>
        ))}
      </ul>
    </nav>
  );
}
