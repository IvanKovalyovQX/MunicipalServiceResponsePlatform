import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from './button.tsx';
import styles from './form.module.css';

export interface DialogProps {
  readonly title: string;
  /** Shown first and read out together with the title. For a message that interrupts the work. */
  readonly warning?: string;
  readonly children: ReactNode;
  /**
   * On a wide screen it stands at the left edge and leaves the rest of the page in sight. On a
   * phone it stands at the lower edge under a strip of the page, or fills the screen.
   */
  readonly beside?: 'strip' | 'screen';
  /** Text of a button beside the title that closes the dialog. Without it there is none. */
  readonly closeLabel?: string;
  /** Escape was pressed. Stop rendering the dialog to close it; otherwise it stays open. */
  readonly onClose: () => void;
}

/** A modal dialog that is open while it is rendered. The browser keeps and returns the focus. */
export function Dialog(props: DialogProps) {
  const { title, warning, beside, closeLabel, children, onClose } = props;
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownTitle = useRef<string>(undefined);
  const lastFocused = useRef<HTMLElement>(undefined);
  const [closings, setClosings] = useState(0);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Closing before the element is removed is what returns the focus.
    return () => dialog?.close();
  }, []);
  useLayoutEffect(() => {
    // The browser has closed it, and it is still rendered: what happens in it must be seen.
    const dialog = ref.current;
    if (closings === 0 || !dialog || dialog.open) return;
    const focused = lastFocused.current;
    dialog.showModal();
    if (focused?.isConnected) focused.focus();
  }, [closings]);
  useLayoutEffect(() => {
    // Checked after every change. The first control may be a destructive one, so reading starts from
    // the title. It continues there when the content is new or the focused control has gone, but
    // the focus is not taken from a control that is still there.
    const { activeElement } = document;
    const kept = activeElement !== ref.current && ref.current?.contains(activeElement);
    const first = shownTitle.current === undefined;
    const changed = shownTitle.current !== title || lastFocused.current?.isConnected === false;
    if (first || (changed && !kept)) {
      const chosen = first && ref.current?.querySelector<HTMLElement>('[data-first-focus]');
      (chosen || heading.current)?.focus();
    }
    shownTitle.current = title;
  });
  const name = (
    <h2 key={title} id={id} ref={heading} tabIndex={-1}>
      {title}
    </h2>
  );
  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${beside ? `${styles.beside} ${styles[beside]}` : ''}`}
      role={warning ? 'alertdialog' : undefined}
      aria-labelledby={id}
      aria-describedby={warning ? `${id}-warning` : undefined}
      onFocus={({ target }) => {
        lastFocused.current = target;
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={(event) => {
        // The browser may close it without asking when Escape is pressed repeatedly.
        if (event.currentTarget.open) return;
        onClose();
        setClosings((count) => count + 1);
      }}
    >
      {closeLabel ? (
        <div className={styles.titleRow}>
          {name}
          <Button variant="secondary" onClick={onClose}>
            {closeLabel}
          </Button>
        </div>
      ) : (
        name
      )}
      {warning && <p id={`${id}-warning`}>{warning}</p>}
      {children}
    </dialog>
  );
}
