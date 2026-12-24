import type { ReactNode } from 'react';
import styles from './form.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

/** For links that look like buttons. */
export const buttonClass = (variant: ButtonVariant = 'primary') =>
  `${styles.button} ${styles[variant]}`;

export interface ButtonProps {
  readonly children: ReactNode;
  readonly variant?: ButtonVariant;
  readonly type?: 'button' | 'submit';
  /** Ignores clicks but keeps the focus, unlike `disabled`. */
  readonly pending?: boolean;
  readonly onClick?: () => void;
  readonly expanded?: boolean;
  /** Extra context for screen readers, for example whose row the button belongs to. */
  readonly describedBy?: string;
}

export function Button({
  children,
  variant,
  type = 'button',
  pending = false,
  onClick,
  expanded,
  describedBy,
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant)}
      aria-disabled={pending || undefined}
      aria-expanded={expanded}
      aria-describedby={describedBy}
      onClick={(event) => {
        if (pending) event.preventDefault();
        else onClick?.();
      }}
    >
      {children}
    </button>
  );
}
