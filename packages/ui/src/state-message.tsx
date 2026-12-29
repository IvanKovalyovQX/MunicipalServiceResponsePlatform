import { Button } from './button.tsx';
import styles from './ui.module.css';

export interface StateMessageProps {
  readonly kind: 'loading' | 'empty' | 'error';
  readonly text: string;
  /** Instead of a page: the text is its main heading. */
  readonly heading?: boolean;
  readonly action?: { readonly label: string; readonly onClick: () => void };
}

/** Shown instead of content while it is loading, missing or failed. */
export function StateMessage({ kind, text, heading = false, action }: StateMessageProps) {
  const Text = heading ? 'h1' : 'p';
  return (
    <div className={styles.message} role={kind === 'error' ? 'alert' : 'status'}>
      <Text className={kind === 'error' ? styles.error : undefined}>{text}</Text>
      {action && <Button onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
