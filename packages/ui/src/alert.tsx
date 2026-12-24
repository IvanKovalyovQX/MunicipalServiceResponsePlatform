import { useEffect, useRef, type ReactNode } from 'react';
import styles from './form.module.css';

export interface AlertProps {
  readonly kind: 'error' | 'info' | 'success';
  readonly children: ReactNode;
  /** Moves the focus here when shown, for when the control that caused it has disappeared. */
  readonly takeFocus?: boolean;
}

export function Alert({ kind, children, takeFocus = false }: AlertProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (takeFocus) ref.current?.focus();
  }, [takeFocus]);
  return (
    <div
      ref={ref}
      tabIndex={takeFocus ? -1 : undefined}
      className={`${styles.alert} ${styles[kind]}`}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
