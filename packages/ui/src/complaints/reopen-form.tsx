import { useTranslation } from '@msrp/i18n';
import { useEffect, useRef, type ReactNode } from 'react';
import { Alert, Announcement } from '../alert.tsx';
import { Button } from '../button.tsx';
import { TextField } from '../fields.tsx';
import { Actions } from '../layout.tsx';
import styles from './complaints.module.css';

const MAX = 1000;
export type ReasonProblem = 'reasonMissing' | 'reasonLong';
/** As the server counts: without the spaces around it, and an emoji is one character. */
export function reasonProblem(reason: string): ReasonProblem | null {
  const length = [...reason.trim()].length;
  if (length === 0) return 'reasonMissing';
  return length > MAX ? 'reasonLong' : null;
}

export interface ReopenFormProps {
  readonly reason: string;
  /** What is wrong with the reason. A new object after every attempt moves the focus there. */
  readonly problem?: { readonly reason: ReasonProblem };
  /** Why the last request failed, if that is not about the reason. */
  readonly failure?: ReactNode;
  readonly isSending: boolean;
  readonly onChange: (reason: string) => void;
  readonly onSend: () => void;
  readonly onCancel: () => void;
}

/** Why a resolved complaint has to be opened again (LIF-09). */
export function ReopenForm(props: ReopenFormProps) {
  const { reason, problem, failure, isSending, onChange, onSend, onCancel } = props;
  const { t } = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (problem) form.current?.querySelector('textarea')?.focus();
  }, [problem]);
  return (
    <form
      ref={form}
      noValidate
      className={styles.form}
      aria-label={t('reopening.open')}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending) onSend();
      }}
    >
      {failure !== undefined && (
        <Alert kind="error" takeFocus>
          {failure}
        </Alert>
      )}
      <TextField
        multiline
        name="reason"
        label={t('reopening.reason')}
        hint={t('reopening.hint')}
        value={reason}
        error={problem && t(`reopening.${problem.reason}`)}
        onChange={onChange}
      />
      {/* Digits only: the hint names the limit. */}
      <p className={styles.note} aria-hidden="true">{`${[...reason.trim()].length} / ${MAX}`}</p>
      <Actions>
        <Button type="submit" pending={isSending}>
          {isSending ? t('report.sending') : t('report.send')}
        </Button>
        <Button variant="secondary" unavailable={isSending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </Actions>
      <Announcement>{isSending ? t('report.sending') : ''}</Announcement>
    </form>
  );
}
