import styles from './ui.module.css';

export interface StateMessageProps {
  readonly kind: 'loading' | 'empty' | 'error';
  readonly text: string;
  readonly action?: { readonly label: string; readonly onClick: () => void };
}

/** Shown instead of content while it is loading, missing or failed. */
export function StateMessage({ kind, text, action }: StateMessageProps) {
  return (
    <div className={styles.message} role={kind === 'error' ? 'alert' : 'status'}>
      <p className={kind === 'error' ? styles.error : undefined}>{text}</p>
      {action && (
        <button type="button" className={styles.button} onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
