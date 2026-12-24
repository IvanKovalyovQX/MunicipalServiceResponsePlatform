import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './form.module.css';

export interface DialogProps {
  readonly title: string;
  /** Shown first and read out together with the title. For a message that interrupts the work. */
  readonly warning?: string;
  readonly children: ReactNode;
  /** Escape was pressed. Stop rendering the dialog to close it. */
  readonly onClose: () => void;
}

/** A modal dialog that is open while it is rendered. The browser keeps and returns the focus. */
export function Dialog({ title, warning, children, onClose }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // The first control may be a destructive one, so reading starts from the title.
    heading.current?.focus();
    // Closing before the element is removed is what returns the focus.
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      role={warning ? 'alertdialog' : undefined}
      aria-labelledby={id}
      aria-describedby={warning ? `${id}-warning` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // The browser may close it without asking when Escape is pressed repeatedly.
        if (!event.currentTarget.open) onClose();
      }}
    >
      <h2 id={id} ref={heading} tabIndex={-1}>
        {title}
      </h2>
      {warning && <p id={`${id}-warning`}>{warning}</p>}
      {children}
    </dialog>
  );
}
