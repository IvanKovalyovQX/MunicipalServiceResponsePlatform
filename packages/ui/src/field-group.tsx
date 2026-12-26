import { useId, type ReactNode } from 'react';
import styles from './form.module.css';

export interface FieldGroupProps {
  readonly title: string;
  /** About all fields of the group. Read out with its title. */
  readonly note?: string;
  readonly children: ReactNode;
}

/** A part of a long form with a heading of its own, below the heading of the page. */
export function FieldGroup({ title, note, children }: FieldGroupProps) {
  const id = useId();
  return (
    <fieldset className={styles.fieldGroup} aria-describedby={note && id}>
      <legend>
        <h2>{title}</h2>
      </legend>
      {note && <p id={id}>{note}</p>}
      {children}
    </fieldset>
  );
}
