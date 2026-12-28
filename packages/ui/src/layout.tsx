import type { ReactNode } from 'react';
import styles from './form.module.css';

/** Blocks one under another with equal space between them. */
export const Stack = ({ children }: { children: ReactNode }) => (
  <div className={styles.stack}>{children}</div>
);

/** Buttons in a row that wraps on a narrow screen. */
export const Actions = ({ children }: { children: ReactNode }) => (
  <div className={styles.actions}>{children}</div>
);

/** Between two ways to do the same. The text is read, the lines are not. */
export const Divider = ({ children }: { children: ReactNode }) => (
  <p className={styles.divider}>{children}</p>
);

export interface DetailsProps {
  readonly items: readonly { readonly term: string; readonly value: ReactNode }[];
}

/** Labelled values. */
export const Details = ({ items }: DetailsProps) => (
  <dl className={styles.details}>
    {items.map(({ term, value }) => (
      <div key={term}>
        <dt>{term}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);
