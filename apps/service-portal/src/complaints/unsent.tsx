import { useTranslation } from '@msrp/i18n';
import { Actions, Button } from '@msrp/ui';
import { Description } from '@msrp/ui/complaints';
import { flushSync } from 'react-dom';
import styles from './complaints.module.css';

/** What had the focus goes away, so it moves to the heading. */
export const dropAnd = (drop: () => void) => {
  flushSync(drop);
  document.querySelector<HTMLElement>('main h1')?.focus();
};

/** A text that cannot be sent any more. It stays until its author closes it (B-12). */
export function Unsent({ text, onDrop }: { text: string; onDrop: () => void }) {
  const { t } = useTranslation();
  return (
    <section className={styles.form}>
      <h2>{t('queue.unsent')}</h2>
      <Description text={text} />
      <Actions>
        <Button variant="secondary" onClick={() => dropAnd(onDrop)}>
          {t('common.close')}
        </Button>
      </Actions>
    </section>
  );
}
