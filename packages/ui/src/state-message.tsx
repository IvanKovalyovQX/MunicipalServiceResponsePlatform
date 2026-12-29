import { Button } from './button.tsx';
import styles from './ui.module.css';

export interface StateMessageProps {
  readonly kind: 'loading' | 'empty' | 'error';
  readonly text: string;
  /** Instead of a page: the text is its main heading. */
  readonly heading?: boolean;
  /** Beside what it is about, and not in the middle of an empty place. */
  readonly compact?: boolean;
  readonly action?: { readonly label: string; readonly onClick: () => void };
}

/** Shown instead of content while it is loading, missing or failed. */
export function StateMessage(props: StateMessageProps) {
  const { kind, text, heading = false, compact = false, action } = props;
  const Text = heading ? 'h1' : 'p';
  return (
    <div
      className={compact ? styles.shortMessage : styles.message}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <Text className={kind === 'error' ? styles.error : undefined}>{text}</Text>
      {action && <Button onClick={action.onClick}>{action.label}</Button>}
    </div>
  );
}
