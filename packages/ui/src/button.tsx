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
  /** The same for an action that is not possible now. The page says why. */
  readonly unavailable?: boolean;
  readonly onClick?: () => void;
  readonly expanded?: boolean;
  /** In a dialog that opens: the focus starts here instead of at the title. */
  readonly firstFocus?: boolean;
  /** For screen readers, when several buttons have one text. It begins with that text. */
  readonly fullName?: string;
  /** Extra context for screen readers, for example whose row the button belongs to. */
  readonly describedBy?: string;
}

export function Button({
  children,
  variant,
  type = 'button',
  pending = false,
  unavailable = false,
  onClick,
  expanded,
  firstFocus,
  fullName,
  describedBy,
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant)}
      aria-disabled={pending || unavailable || undefined}
      aria-busy={pending || undefined}
      aria-expanded={expanded}
      aria-label={fullName}
      aria-describedby={describedBy}
      data-first-focus={firstFocus || undefined}
      onClick={(event) => {
        if (pending || unavailable) event.preventDefault();
        else onClick?.();
      }}
    >
      {children}
    </button>
  );
}
