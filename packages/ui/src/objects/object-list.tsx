import type { ReactNode } from 'react';
import styles from './objects.module.css';

/** Turns the content of an entry into a link. The application knows the addresses. */
export type LinkTo<T> = (item: T, content: ReactNode) => ReactNode;

export interface ObjectListProps<T extends { readonly id: string }> {
  readonly label: string;
  readonly items: readonly T[];
  readonly title: (item: T) => string;
  /** What tells entries with the same title apart. */
  readonly notes: (item: T) => readonly (string | undefined)[];
  readonly link: LinkTo<T>;
}

export function ObjectList<T extends { readonly id: string }>(props: ObjectListProps<T>) {
  const { label, items, title, notes, link } = props;
  return (
    <ul className={styles.list} aria-label={label}>
      {items.map((item) => (
        <li key={item.id}>
          {link(
            item,
            <>
              <span className={styles.title}>{title(item)}</span>{' '}
              <span className={styles.note}>{notes(item).filter(Boolean).join(' · ')}</span>
            </>,
          )}
        </li>
      ))}
    </ul>
  );
}
