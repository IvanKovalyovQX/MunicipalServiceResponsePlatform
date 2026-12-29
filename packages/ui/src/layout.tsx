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
  /** The values in one line. Their labels are for screen readers only. */
  readonly inline?: boolean;
}

/** Labelled values. */
export const Details = ({ items, inline = false }: DetailsProps) => (
  <dl className={`${styles.details} ${inline ? styles.values : ''}`}>
    {items.map(({ term, value }) => (
      <div key={term}>
        <dt className={inline ? styles.announcement : undefined}>{term}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);
