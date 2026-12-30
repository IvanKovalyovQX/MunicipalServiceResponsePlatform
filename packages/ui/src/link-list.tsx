import type { ReactNode } from 'react';
import styles from './ui.module.css';

export interface LinkListProps {
  readonly label: string;
  /** Side by side, with a line under the current one. They stay links with addresses. */
  readonly tabs?: boolean;
  /** `link` is an anchor or a router link. The current one has `aria-current`. */
  readonly items: readonly { readonly id: string; readonly link: ReactNode }[];
}

export function LinkList({ label, items, tabs = false }: LinkListProps) {
  return (
    <nav aria-label={label} data-tabs={tabs || undefined}>
      {/* Safari takes the role from a list without marks. */}
      <ul className={tabs ? styles.tabLinks : styles.list} role={tabs ? 'list' : undefined}>
        {items.map(({ id, link }) => (
          <li key={id}>{link}</li>
        ))}
      </ul>
    </nav>
  );
}
