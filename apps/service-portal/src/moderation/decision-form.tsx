import type { StaffComplaint } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Alert, Announcement, Button, Details, RadioGroup, TextField } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { Description } from '@msrp/ui/complaints';
import { useEffect, useId, useRef } from 'react';
import styles from '../complaints/complaints.module.css';
import { useFileName } from '../complaints/facts.tsx';
import { dropAnd, Unsent } from '../complaints/unsent.tsx';
import {
  CHOICES,
  decisionRefusal,
  hasChanges,
  isDecisionUnsent,
  isOutcomeUnknown,
  isProcessing,
  itemsOf,
  needsComment,
  type DecisionRefusal,
  type FileItem,
  type Item,
} from './decision.ts';
import { isChoice, type Decision } from './use-decision.ts';

const REFUSALS = {
  decided: 'moderation.changed',
  processing: 'moderation.processing',
  changed: 'queue.changed',
  notAllowed: 'queue.notAllowed',
  unconfirmed: 'queue.unconfirmed',
} as const satisfies Record<DecisionRefusal, string>;

export interface DecisionFormProps {
  readonly card: StaffComplaint;
  readonly decision: Decision;
}

/** What the public sees of a complaint, for the portal admin who decides it (PRV-04, PRV-06). */
export function DecisionSection({ card, decision }: DecisionFormProps) {
  const { t } = useTranslation();
  const { draft, saved, choose, comment, send } = decision;
  const { error } = draft;
  // It was rejected meanwhile. What the person had begun does not go away without a word.
  const isOver = !card.canModerate;
  if (isOver && !isDecisionUnsent(draft) && saved === 0) return null;
  const refusal = error === undefined ? null : decisionRefusal(error);
  let message;
  if (isOver) message = isDecisionUnsent(draft) && !isOutcomeUnknown(draft) && t('queue.changed');
  else if (error !== undefined) message = refusal ? t(REFUSALS[refusal]) : problemText(t, error);
  return (
    <section className={styles.block} data-moderation>
      <h2>{t('moderation.title')}</h2>
      {saved > 0 && (
        <Alert key={saved} kind="success" takeFocus>
          {t('moderation.saved')}
        </Alert>
      )}
      {message && (
        <Alert kind="error" takeFocus>
          {message}
        </Alert>
      )}
      {isOver && isDecisionUnsent(draft) && <LeftDecision decision={decision} />}
      {!isOver && card.filesUnavailable && (
        // Nobody can decide about files that they do not see (W-03).
        <p className={styles.note}>{t('complaint.filesUnavailable')}</p>
      )}
      {!isOver && !card.filesUnavailable && <Form {...{ card, draft, choose, comment, send }} />}
    </section>
  );
}

/** What is left of a decision when the complaint cannot be decided any more. */
export function LeftDecision({ decision }: { decision: Decision }) {
  const { t } = useTranslation();
  const { draft, send, drop } = decision;
  const { isSending = false } = draft;
  const text = draft.comment.trim();
  const isUnknown = isOutcomeUnknown(draft);
  if (!isUnknown && text) return <Unsent text={text} onDrop={drop} />;
  return (
    <div className={styles.block}>
      {isUnknown && !isSending && (
        // It may have been saved, and sending it again is how to find out.
        <Alert kind="error" takeFocus>
          {t('queue.unconfirmed')}
        </Alert>
      )}
      {isUnknown && text && (
        <Details items={[{ term: t('moderation.comment'), value: <Description text={text} /> }]} />
      )}
      <Actions>
        {isUnknown && (
          <Button pending={isSending} onClick={() => void send()}>
            {isSending ? t('queue.sending') : t('moderation.save')}
          </Button>
        )}
        <Button variant="secondary" unavailable={isSending} onClick={() => dropAnd(drop)}>
          {t('common.close')}
        </Button>
      </Actions>
      <Announcement>{isSending ? t('queue.sending') : ''}</Announcement>
    </div>
  );
}

type FormProps = Pick<Decision, 'draft' | 'choose' | 'comment' | 'send'> &
  Pick<DecisionFormProps, 'card'>;
function Form({ card, draft, choose, comment, send }: FormProps) {
  const { t } = useTranslation();
  const id = useId();
  const place = useRef<HTMLFormElement>(null);
  const fileName = useFileName(card);
  const { problems, isSending = false } = draft;
  const items = itemsOf(card, draft);
  const isBlocked = isProcessing(card);
  const showsComment = needsComment(items);
  const available = [...(isBlocked ? [] : [items.text, ...items.files]), ...items.evidence];
  // While something waits, pressing the button says what is missing.
  const isWaiting = !isBlocked && card.moderationStatus === 'PENDING';
  const isPossible = hasChanges(items) || isWaiting || draft.unconfirmed !== undefined;

  const shownBefore = useRef(problems);
  useEffect(() => {
    if (problems === shownBefore.current) return;
    shownBefore.current = problems;
    place.current?.querySelector<HTMLElement>('[data-invalid]')?.focus();
  }, [problems]);

  const choice = (item: Item, label: string, isDisabled = false) => {
    let state: 'NOT_DECIDED' | 'SHOWN' | 'HIDDEN' = 'NOT_DECIDED';
    if (item.present) state = item.present === 'HIDE' ? 'HIDDEN' : 'SHOWN';
    const isMissing = problems?.missing.includes(item.key) && !item.chosen;
    return (
      <RadioGroup
        inline
        name={`${id}-${item.key}`}
        label={label}
        hint={t(`moderation.state.${state}`)}
        error={isMissing ? t('moderation.choiceMissing') : undefined}
        disabled={isDisabled || isSending}
        options={CHOICES.map((value) => ({ value, label: t(`moderation.${value}`) }))}
        value={item.chosen ?? ''}
        onChange={(value) => {
          if (isChoice(value)) choose({ [item.key]: value });
        }}
      />
    );
  };
  const fileChoice = (item: FileItem, isDisabled = false) => (
    <li key={item.key} className={styles.decision} data-row>
      {item.file.preview && <img src={item.file.preview.url} alt="" loading="lazy" />}
      {choice(item, fileName(item.key), isDisabled)}
    </li>
  );
  const commentText = {
    missing: t('moderation.commentMissing'),
    long: t('queue.error.commentLong'),
    invalid: t('fieldError.INVALID'),
  };
  return (
    <form
      ref={place}
      noValidate
      className={styles.form}
      aria-label={t('moderation.title')}
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSending && isPossible) void send();
      }}
    >
      {isBlocked && (
        <p id={`${id}-processing`} className={styles.note}>
          {t('moderation.processing')}
        </p>
      )}
      <div className={styles.decision} data-row>
        {choice(items.text, t('queue.label.description'), isBlocked)}
      </div>
      {items.files.length > 0 && (
        <>
          <h3>{t('queue.label.files')}</h3>
          <ul className={styles.list} aria-label={t('queue.label.files')}>
            {items.files.map((item) => fileChoice(item, isBlocked))}
          </ul>
        </>
      )}
      {items.evidence.length > 0 && (
        <>
          <h3>{t('queue.label.evidence')}</h3>
          <ul className={styles.list} aria-label={t('queue.label.evidence')}>
            {items.evidence.map((item) => fileChoice(item))}
          </ul>
        </>
      )}
      {available.some(({ chosen }) => chosen === 'HIDE') && (
        <p className={styles.note}>{t('moderation.oldLinks')}</p>
      )}
      {showsComment && (
        <TextField
          multiline
          name="comment"
          label={t('moderation.comment')}
          hint={t('queue.form.staffHint')}
          value={draft.comment}
          error={problems?.comment && commentText[problems.comment]}
          onChange={comment}
        />
      )}
      <Actions>
        <Button
          type="submit"
          pending={isSending}
          unavailable={!isPossible}
          describedBy={isBlocked ? `${id}-processing` : undefined}
        >
          {isSending ? t('queue.sending') : t('moderation.save')}
        </Button>
        <Button
          variant="secondary"
          unavailable={isSending || available.length === 0}
          onClick={() =>
            choose(Object.fromEntries(available.map(({ key }) => [key, 'SHOW' as const])))
          }
        >
          {t('moderation.showAll')}
        </Button>
      </Actions>
      <Announcement>{isSending ? t('queue.sending') : ''}</Announcement>
    </form>
  );
}
