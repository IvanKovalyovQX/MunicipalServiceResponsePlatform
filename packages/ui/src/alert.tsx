import { useEffect, useRef, type ReactNode } from 'react';
import styles from './form.module.css';

export interface AlertProps {
  readonly kind: 'error' | 'info' | 'success';
  readonly children: ReactNode;
  /** Moves the focus here when shown, for when the control that caused it has disappeared. */
  readonly takeFocus?: boolean;
}

/**
 * News for screen readers only. It is always on the page, because a region that appears together
 * with its text may not be read out.
 */
export const Announcement = ({ children }: { children: ReactNode }) => (
  <div role="status" className={styles.announcement}>
    {children}
  </div>
);

export interface NoticeProps {
  readonly kind: AlertProps['kind'];
  /** Changes with every message, so that a repeated one is announced again. */
  readonly id: number;
  readonly children: ReactNode;
}

/**
 * The result of the last action, for a page where the focus goes somewhere else. Its place is
 * always there, because a region that appears together with its text may not be read out.
 */
export const NoticePlace = ({ notice }: { notice?: NoticeProps }) => (
  <div role="status">
    {notice && (
      <div key={notice.id} className={`${styles.alert} ${styles[notice.kind]}`}>
        {notice.children}
      </div>
    )}
  </div>
);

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
