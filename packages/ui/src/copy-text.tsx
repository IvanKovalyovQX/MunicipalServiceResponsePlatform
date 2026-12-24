import { useState } from 'react';
import { Button } from './button.tsx';
import styles from './form.module.css';

export interface CopyTextProps {
  readonly text: string;
  readonly label: string;
  readonly copied: string;
  readonly failed: string;
}

/** A copy button. The text itself must also be on the page, because copying can be forbidden. */
export function CopyButton({ text, label, copied, failed }: CopyTextProps) {
  const [result, setResult] = useState<'copied' | 'failed'>();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };
  return (
    <div className={styles.actions}>
      <Button variant="secondary" onClick={() => void copy()}>
        {label}
      </Button>
      <span role="status">{result && { copied, failed }[result]}</span>
    </div>
  );
}
