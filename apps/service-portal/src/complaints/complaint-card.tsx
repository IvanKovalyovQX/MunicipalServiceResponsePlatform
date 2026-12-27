import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Announcement, Button, Details, focusHeading } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { Description, EarlierEvidence, MediaGallery, useObjectName } from '@msrp/ui/complaints';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { helpFor, toPortalPath } from '../access.ts';
import { PortalPage, type PortalHeaderProps } from '../portal-page.tsx';
import {
  FORM_ACTIONS,
  formsOf,
  isFormUnsent,
  isGone,
  type FormAction,
  type FormDraft,
} from './action-form.ts';
import { ActionForm } from './action-form-view.tsx';
import type { CardOrigin } from './complaint-list.tsx';
import { ComplaintHistory } from './complaint-history.tsx';
import { ComplaintMap, type ComplaintMapProps } from './complaint-map.tsx';
import styles from './complaints.module.css';
import { StateLine, useComplaintUnit } from './facts.tsx';
import { districtOf } from './place-fields.tsx';
import { keys, type ComplaintsPort } from './port.ts';
import { useRefreshOnReturn } from './refresh.ts';
import { dropAnd, Unsent } from './unsent.tsx';
import { isDecisionUnsent, isOutcomeUnknown } from '../moderation/decision.ts';
import { DecisionSection, LeftDecision } from '../moderation/decision-form.tsx';
import { useDecision, type Decision } from '../moderation/use-decision.ts';
import { useActions, type Actions as ComplaintActions, type Notice } from './use-actions.ts';

interface Refreshes {
  readonly count: number;
  readonly isRunning: boolean;
  /** What the last one that a person asked for has brought. */
  readonly found?: StaffComplaint;
}

export interface ComplaintCardProps {
  readonly me: StaffMe;
  readonly id: string;
  readonly port: ComplaintsPort;
  readonly map: ComplaintMapProps['map'];
  readonly onLanguage?: PortalHeaderProps['onLanguage'];
}

/** One complaint with everything that staff may see and do (PRT-02, PRT-03). */
export function ComplaintCard({ me, id, port, map, onLanguage }: ComplaintCardProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const found = useQuery({
    queryKey: keys.card(me.id, id),
    queryFn: ({ signal }) => port.getComplaint(id, signal),
  });
  const read = () => found.refetch({ cancelRefetch: false });
  useRefreshOnReturn(read);
  const [refreshes, setRefreshes] = useState<Refreshes>({ count: 0, isRunning: false });
  const [refreshError, setRefreshError] = useState<unknown>();
  const refresh = async () => {
    setRefreshError(undefined);
    setRefreshes((last) => ({ ...last, isRunning: true }));
    const { data, error } = await read();
    if (error && !isGone(error)) setRefreshError(error);
    setRefreshes(({ count }) => ({
      ...{ count: count + 1, isRunning: false },
      found: error ? undefined : data,
    }));
  };

  // What was read before is no longer this person's business.
  const isUnavailable = isGone(found.error);
  const card = isUnavailable ? undefined : found.data;
  const actions = useActions({ me, id, port, card });
  const { notice, draft } = actions;
  const decision = useDecision({ me, id, port });
  const number = card?.number ?? (isUnavailable ? draft?.card.number : undefined);
  const { from } = (location.state ?? {}) as Partial<CardOrigin>;
  const isLoading = !card && !isUnavailable && !found.isError;
  useHeadingWhenLost();

  return (
    <PortalPage
      wide
      role={me.role}
      onLanguage={onLanguage}
      help={helpFor(me.role, '/complaints')}
      isLoading={isLoading}
      title={number === undefined ? t('complaint.page') : t('complaint.pageNumber', { number })}
    >
      {notice && <NoticeText key={notice.id} notice={notice} />}
      <Actions>
        <Link to={toPortalPath(from ?? '/complaints')}>{t('queue.card.back')}</Link>
        {card && (
          <Button variant="secondary" pending={refreshes.isRunning} onClick={() => void refresh()}>
            {t('queue.refresh')}
          </Button>
        )}
      </Actions>
      {refreshError !== undefined && <Alert kind="error">{problemText(t, refreshError)}</Alert>}
      {isUnavailable ? (
        <Unavailable {...{ me, port, actions, decision }} />
      ) : (
        <Loaded value={toLoadable(found)}>
          {(complaint) => (
            <div className={styles.block}>
              <Facts card={complaint} refreshes={refreshes} />
              <DecisionSection card={complaint} decision={decision} />
              <ActionList {...{ me, port, actions }} card={complaint} />
              <ComplaintMap
                key={complaint.objectId}
                {...{ port, map }}
                objectId={complaint.objectId}
              />
              <ComplaintHistory card={complaint} />
            </div>
          )}
        </Loaded>
      )}
    </PortalPage>
  );
}

/** What had the focus may go away with the state it belonged to (AC-NFR-03). */
function useHeadingWhenLost() {
  const last = useRef<EventTarget | null>(null);
  useEffect(() => {
    const note = ({ target }: FocusEvent) => {
      last.current = target;
    };
    document.addEventListener('focusin', note);
    return () => document.removeEventListener('focusin', note);
  }, []);
  useEffect(() => {
    const isLost = last.current instanceof Element && !last.current.isConnected;
    if (!isLost || document.activeElement !== document.body) return;
    const heading = document.querySelector<HTMLElement>('main h1');
    // Without scrolling: Safari does not focus a button that is clicked, so this may be an open form.
    if (heading) focusHeading(heading);
  });
}

function NoticeText({ notice }: { notice: Notice }) {
  const { t } = useTranslation();
  let text;
  if (notice.kind === 'done') text = t(`queue.done.${notice.action}`);
  else if (notice.kind === 'refused') text = t(`queue.${notice.text}`);
  else text = problemText(t, notice.error);
  return (
    <Alert kind={notice.kind === 'done' ? 'success' : 'error'} takeFocus>
      {text}
    </Alert>
  );
}

interface FactsProps {
  readonly card: StaffComplaint;
  /** Changes when the person has asked for the present state, which is then read out. */
  readonly refreshes: Refreshes;
}
function Facts({ card, refreshes }: FactsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const nameOf = useObjectName();
  const unitText = useComplaintUnit();
  const { assignee, assigned, rejection, evidence, closingComment } = card;
  const hiddenMark = t('moderation.state.HIDDEN');
  let who = t('queue.assigned.NONE');
  if (assigned === 'ME') who = t('queue.assigned.ME');
  else if (assigned === 'OTHER') who = assignee?.name ?? t('queue.assigned.unknown');
  return (
    <>
      <div className={styles.block} data-state>
        <StateLine facts={card} />
      </div>
      <Announcement>
        {/* Only what a person asked for, and only while it is true. After an action its result is
            read out already. */}
        {refreshes.found === card && (
          <div key={refreshes.count}>
            <StateLine facts={card} />
          </div>
        )}
      </Announcement>
      <Details
        items={[
          { term: t('queue.filter.category'), value: card.category.name[locale] },
          { term: t('queue.label.object'), value: nameOf(card.object) },
          { term: t('queue.filter.district'), value: districtOf(card)[locale] },
          { term: t('queue.label.unit'), value: unitText(card.unit) },
          { term: t('queue.label.assignee'), value: who },
          {
            term: t('queue.label.moderation'),
            value: t(`queue.moderation.${card.moderationStatus}`),
          },
          { term: t('queue.label.subscribers'), value: card.subscriberCount },
        ]}
      />
      {(card.namesUnavailable || card.unitsUnavailable) && (
        <p className={styles.note}>{t('queue.card.noNames')}</p>
      )}
      <section className={styles.block}>
        <h2>{t('queue.label.description')}</h2>
        <Description text={card.description} />
        {card.moderationStatus === 'TEXT_HIDDEN' && <p className={styles.mark}>{hiddenMark}</p>}
      </section>
      <section className={styles.block}>
        <h2>{t('queue.label.files')}</h2>
        <MediaGallery label={t('queue.label.files')} files={card.files} hiddenMark={hiddenMark} />
      </section>
      {card.filesUnavailable && <p className={styles.note}>{t('complaint.filesUnavailable')}</p>}
      {(evidence.length > 0 || closingComment) && (
        <section className={styles.block}>
          <h2>{t('queue.label.evidence')}</h2>
          {closingComment && <Description text={closingComment} />}
          <MediaGallery
            label={t('queue.label.evidence')}
            files={evidence}
            hiddenMark={hiddenMark}
          />
        </section>
      )}
      <EarlierEvidence
        rounds={card.earlierEvidence}
        closedAt={card.closedAt}
        timeZone={card.timeZone}
        hiddenMark={hiddenMark}
      />
      {rejection && (
        <section className={styles.block}>
          <p>{t('complaint.rejectionReason', { reason: rejection.reason.name[locale] })}</p>
          <Description text={rejection.comment} />
        </section>
      )}
    </>
  );
}

interface ActionsProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly actions: ComplaintActions;
}

function useLabels() {
  const { t } = useTranslation();
  return (action: FormAction, card: StaffComplaint) =>
    t(`queue.action.${action === 'transfer' && !card.unit ? 'route' : action}`);
}

function ActionList({ me, port, actions, card }: ActionsProps & { card: StaffComplaint }) {
  const { t } = useTranslation();
  const labelOf = useLabels();
  const place = useRef<HTMLDivElement>(null);
  const { draft, isTaking, take, toggle, change, cancel, send } = actions;
  const isOffered = (action: FormAction) => card.actions.includes(action);
  const hasText = (action: FormAction) => {
    const form = draft?.forms[action];
    return form !== undefined && isFormUnsent(form);
  };
  // A form that is no longer possible stays until the person has seen what happened.
  const shown = FORM_ACTIONS.filter(
    (action) => isOffered(action) || draft?.open === action || hasText(action),
  );
  const focusButton = (action: FormAction) => {
    const button = place.current?.querySelector<HTMLElement>(`[data-action="${action}"] button`);
    (button ?? document.querySelector<HTMLElement>('main h1'))?.focus();
  };
  if (shown.length === 0 && !card.actions.includes('take')) return null;
  return (
    <div ref={place} className={styles.block}>
      {card.actions.includes('take') && (
        <Actions>
          <Button pending={isTaking} onClick={() => void take()}>
            {t(isTaking ? 'queue.sending' : 'queue.action.take')}
          </Button>
        </Actions>
      )}
      {shown.map((action) => {
        const form = draft?.forms[action];
        const isOpen = draft?.open === action;
        const label = labelOf(action, card);
        return (
          <div key={action} className={styles.block} data-action={action}>
            <Actions>
              <Button
                variant={action === 'close' && !isOpen ? 'primary' : 'secondary'}
                expanded={isOpen}
                onClick={() => toggle(action)}
              >
                {label}
              </Button>
            </Actions>
            {isOpen && form && (
              <ActionForm
                {...{ me, port, action, label, card, form }}
                isOffered={isOffered(action)}
                onChange={(next) => change(action, next)}
                onCancel={() => {
                  flushSync(() => cancel(action));
                  focusButton(action);
                }}
                onSend={(version) => send(action, version)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

const isUnknown = ({ sentVersion, isSending }: FormDraft) =>
  sentVersion !== undefined || isSending === true;
const textOf = ({ value }: FormDraft) => value.comment.trim();

/** Not there, or no longer this person's. What they had typed is still theirs (B-12). */
function Unavailable({ me, port, actions, decision }: ActionsProps & { decision: Decision }) {
  const { t } = useTranslation();
  const labelOf = useLabels();
  const { draft, change, cancel, send } = actions;
  // Without a text there is nothing to show, and nothing to warn about when the page is closed.
  const useless = draft && formsOf(draft).find(([, form]) => !isUnknown(form) && !textOf(form));
  const uselessAction = useless?.[0];
  useEffect(() => {
    if (uselessAction) cancel(uselessAction);
  });
  const isDecisionUseless =
    isDecisionUnsent(decision.draft) &&
    !decision.draft.comment.trim() &&
    !isOutcomeUnknown(decision.draft);
  useEffect(() => {
    if (isDecisionUseless) decision.drop();
  });
  return (
    <>
      {/* It can replace a card that was open, so it has to be read out. */}
      <p role="alert">{t('queue.card.notFound')}</p>
      {decision.saved > 0 && (
        // The repeat was recognised, although the card is not theirs any more.
        <Alert key={decision.saved} kind="success" takeFocus>
          {t('moderation.saved')}
        </Alert>
      )}
      {draft &&
        formsOf(draft).map(([action, form]) => {
          if (!isUnknown(form) && !textOf(form)) return null;
          const label = labelOf(action, draft.card);
          return isUnknown(form) ? (
            // It may have been saved, and sending it again is how to find out.
            <ActionForm
              key={action}
              {...{ me, port, action, label, form }}
              card={draft.card}
              isOffered={false}
              onChange={(next) => change(action, next)}
              onCancel={() => dropAnd(() => cancel(action))}
              onSend={(version) => send(action, version)}
            />
          ) : (
            <Unsent key={action} text={form.value.comment} onDrop={() => cancel(action)} />
          );
        })}
      {isDecisionUnsent(decision.draft) && <LeftDecision decision={decision} />}
    </>
  );
}
