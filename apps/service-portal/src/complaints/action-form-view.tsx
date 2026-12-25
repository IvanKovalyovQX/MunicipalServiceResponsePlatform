import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Alert, Announcement, Button, Dialog, TextField } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { nameOf, type DraftFile } from '@msrp/ui/complaints';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import {
  evidenceGap,
  findProblems,
  isForResident,
  refusalOf,
  type FieldProblem,
  type FormAction,
  type FormDraft,
} from './action-form.ts';
import styles from './complaints.module.css';
import { EvidenceField } from './evidence-field.tsx';
import { PlaceFields, ReasonField } from './place-fields.tsx';
import type { ComplaintsPort } from './port.ts';

const NO_FILES: readonly DraftFile[] = [];
const noFiles = () => NO_FILES;
const never = () => () => undefined;

export interface ActionFormProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly action: FormAction;
  readonly label: string;
  /** The complaint as it is now, or as it was last seen. */
  readonly card: StaffComplaint;
  readonly form: FormDraft;
  /** Whether the server offers the action now. */
  readonly isOffered: boolean;
  readonly onChange: (change: Partial<FormDraft>) => void;
  readonly onCancel: () => void;
  readonly onSend: (version?: number) => Promise<void>;
}

/** One action with its comment, and for rejecting and closing a window that asks again. */
export function ActionForm(props: ActionFormProps) {
  const { me, port, action, label, card, form, isOffered, onChange, onCancel, onSend } = props;
  const { value, isSending = false, sentVersion, problems = {}, error } = form;
  const { t } = useTranslation();
  const id = useId();
  const place = useRef<HTMLFormElement>(null);
  const files = useSyncExternalStore(
    form.files?.subscribe ?? never,
    form.files?.current ?? noFiles,
  );
  /** The version that the open window asks about. */
  const [asked, setAsked] = useState<number>();
  const [canTransfer, setCanTransfer] = useState(true);
  const [news, setNews] = useState('');
  const needsConfirming = action === 'reject' || action === 'close';
  // An administrator who returns somebody else's complaint has to say why.
  const needsComment =
    action === 'transfer' ||
    action === 'reject' ||
    (action === 'release' && me.role !== 'EXECUTOR');

  const shownBefore = useRef(form.problems);
  useEffect(() => {
    if (form.problems === shownBefore.current) return;
    shownBefore.current = form.problems;
    const field = place.current?.querySelector<HTMLElement>('[data-invalid]');
    // Moving the focus reads the error out. If the focus is there already, nothing else would.
    if (field && field === document.activeElement) {
      const text = field.getAttribute('aria-describedby')?.split(' ').at(-1);
      setNews((text && document.getElementById(text)?.textContent) || '');
    } else field?.focus();
  }, [form.problems]);

  const gap = action === 'close' ? evidenceGap(files) : null;
  const isPossible = isOffered || sentVersion !== undefined;
  const isUnavailable =
    !isPossible ||
    gap !== null ||
    (action === 'transfer' && !canTransfer && sentVersion === undefined);

  const submit = () => {
    if (isSending || isUnavailable) return;
    setNews('');
    const found = findProblems(action, form, card, needsComment);
    if (Object.keys(found).length > 0) return onChange({ problems: found, error: undefined });
    onChange({ problems: undefined, error: undefined });
    if (needsConfirming) setAsked(card.version);
    else void onSend();
  };
  const confirm = async () => {
    // If the complaint changes behind the window, the server refuses and the person is told.
    await onSend(asked);
    setAsked(undefined);
  };
  // After a refusal the window goes away together with what it asked about.
  const isConfirming = asked !== undefined && error === undefined && form.problems === undefined;
  const { fileText, ...texts } = {
    comment: textOf(t, problems.comment, files),
    reason: textOf(t, problems.reason, files),
    categoryId: textOf(t, problems.categoryId, files),
    districtId: textOf(t, problems.districtId, files),
    fileText: textOf(t, problems.evidenceMediaIds, files),
  };
  const sending = isSending ? t('queue.sending') : '';
  const refusal = error === undefined ? null : refusalOf(error);

  return (
    <form
      ref={place}
      noValidate
      className={styles.form}
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {error !== undefined && (
        <Alert kind="error" takeFocus>
          {refusal ? t(`queue.${refusal}`) : problemText(t, error)}
        </Alert>
      )}
      {action === 'transfer' && (
        <PlaceFields
          {...{ port, card, value }}
          isFixed={isSending || sentVersion !== undefined}
          errors={texts}
          onChange={(change, gone) =>
            onChange({
              ...(gone && { problems: { ...problems, ...gone } }),
              value: { ...value, ...change },
              ...(form.chosen && { chosen: { ...form.chosen, ...change } }),
            })
          }
          onPossible={setCanTransfer}
        />
      )}
      {action === 'reject' && (
        <ReasonField
          {...{ port, card }}
          value={value.reason}
          error={texts.reason}
          onChange={(reason) => onChange({ value: { ...value, reason } })}
        />
      )}
      {form.files && (
        <EvidenceField {...{ me, port, card, files }} store={form.files} error={fileText} />
      )}
      <TextField
        multiline
        name="comment"
        optional={!needsComment}
        label={t(needsComment ? 'queue.form.comment' : 'queue.form.commentOptional')}
        hint={t(isForResident(action) ? 'queue.form.residentHint' : 'queue.form.staffHint')}
        value={value.comment}
        error={texts.comment}
        onChange={(comment) => onChange({ value: { ...value, comment } })}
      />
      {gap && (
        <p id={`${id}-gap`} className={styles.note}>
          {t(`queue.error.${gap}`)}
        </p>
      )}
      <Actions>
        <Button
          type="submit"
          variant={action === 'reject' ? 'danger' : 'primary'}
          pending={isSending}
          unavailable={isUnavailable}
          describedBy={gap ? `${id}-gap` : undefined}
        >
          {isSending ? t('queue.sending') : label}
        </Button>
        <Button variant="secondary" unavailable={isSending} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </Actions>
      <Announcement>{isConfirming ? '' : news || sending}</Announcement>
      {isConfirming && needsConfirming && (
        <ConfirmDialog
          {...{ action, label, isSending }}
          number={card.number}
          onClose={() => {
            // Closing would not stop a request that is on its way.
            if (!isSending) setAsked(undefined);
          }}
          onConfirm={() => void confirm()}
        />
      )}
    </form>
  );
}

function textOf(
  t: TFunction,
  problem: FieldProblem | undefined,
  files: readonly DraftFile[],
): string | undefined {
  if (!problem) return undefined;
  if (problem.text === 'invalid') return t('fieldError.INVALID');
  if (problem.text !== 'fileGone' && problem.text !== 'tooMany') {
    return t(`queue.error.${problem.text}`);
  }
  // It has been removed, as the message asked.
  const file = files.find(({ key }) => key === problem.file.key);
  if (!file) return undefined;
  const name = nameOf(t, files, file);
  return problem.text === 'tooMany'
    ? t('report.tooMany', { name })
    : t('queue.error.fileGone', { name });
}

interface ConfirmDialogProps {
  readonly action: 'reject' | 'close';
  readonly label: string;
  readonly number: number;
  readonly isSending: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}
function ConfirmDialog(props: ConfirmDialogProps) {
  const { action, label, number, isSending, onClose, onConfirm } = props;
  const { t } = useTranslation();
  const texts = action === 'reject' ? 'queue.confirmReject' : 'queue.confirmClose';
  return (
    <Dialog title={t(`${texts}.title`, { number })} warning={t(`${texts}.text`)} onClose={onClose}>
      <Actions>
        <Button variant="secondary" unavailable={isSending} onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          variant={action === 'reject' ? 'danger' : 'primary'}
          pending={isSending}
          onClick={onConfirm}
        >
          {isSending ? t('queue.sending') : label}
        </Button>
      </Actions>
      <Announcement>{isSending ? t('queue.sending') : ''}</Announcement>
    </Dialog>
  );
}
