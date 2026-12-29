import type { OwnComplaint, ReopenComplaint, ReopenedComplaint } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Alert, Button, Stack } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import {
  formatDay,
  formatTime,
  reasonProblem,
  ReopenForm,
  type ReopenFormProps,
} from '@msrp/ui/complaints';
import { useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { useBeforeUnload } from 'react-router';
import { ApiError } from './api.ts';
import { reopenDrafts } from './reopen-draft.ts';

export interface ReopenPort {
  readonly reopen: (id: string, body: ReopenComplaint) => Promise<ReopenedComplaint>;
  /** Reads the page again, for everybody who shows it. */
  readonly reread: () => Promise<OwnComplaint | undefined>;
}

/** What became of a request that was not answered with success. */
type Outcome = 'done' | 'expired' | 'unavailable' | 'unconfirmed' | 'changed' | 'other';

/**
 * A service that is down answers the same whether the request reached the complaint or not. Only
 * the complaint itself tells, so the resident is never told something that may be untrue.
 */
async function outcomeOf(
  error: unknown,
  sent: ReopenComplaint,
  reread: ReopenPort['reread'],
): Promise<Outcome> {
  if (!(error instanceof ApiError)) return 'unconfirmed';
  const { code, status } = error;
  if (code === 'REOPEN_WINDOW_EXPIRED') return 'expired';
  if (code === 'VERSION_CONFLICT' || code === 'INVALID_TRANSITION') return 'changed';
  if (status < 500) return 'other';
  const now = await reread().catch(() => undefined);
  if (!now) return 'unconfirmed';
  if (now.version === sent.version) return 'unavailable';
  return now.earlierEvidence.some(({ reopenReason }) => reopenReason === sent.reason)
    ? 'done'
    : 'changed';
}

interface Failure {
  readonly outcome: Exclude<Outcome, 'done'>;
  readonly error: unknown;
}
const failureText = (t: TFunction, { outcome, error }: Failure): string => {
  if (outcome === 'other') return problemText(t, error);
  return t(outcome === 'changed' ? 'queue.changed' : `reopening.${outcome}`);
};

export interface ReopeningProps {
  readonly residentId: string;
  readonly complaint: OwnComplaint;
  readonly port: ReopenPort;
}

/** Until when the author can reopen the complaint, and the form for it (LIF-09). */
export function Reopening({ residentId, complaint, port }: ReopeningProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { id, status, canReopen, reopenUntil, timeZone } = complaint;
  const draft = useSyncExternalStore(reopenDrafts.subscribe, () =>
    reopenDrafts.find(residentId, id),
  );
  /** The version that a successful reopening has made. */
  const [done, setDone] = useState<number>();
  const [problem, setProblem] = useState<ReopenFormProps['problem']>();
  const [failure, setFailure] = useState<Failure>();
  const place = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  useBeforeUnload((event) => {
    if (draft?.reason.trim()) event.preventDefault();
  });

  const send = async () => {
    if (!draft || busy.current) return;
    setFailure(undefined);
    const wrong = reasonProblem(draft.reason);
    setProblem(wrong ? { reason: wrong } : undefined);
    if (wrong) return;
    busy.current = true;
    const body = {
      version: draft.sentVersion ?? complaint.version,
      reason: draft.reason.trim(),
    };
    reopenDrafts.change(residentId, id, { isSending: true });
    let outcome: Outcome = 'done';
    let refusal: unknown;
    try {
      await port.reopen(id, body);
    } catch (error) {
      refusal = error;
      outcome = await outcomeOf(error, body, port.reread);
    }
    if (outcome === 'done') {
      // The present state first, so that the message and the page say the same.
      await port.reread().catch(() => undefined);
      setDone(body.version + 1);
      reopenDrafts.end(residentId, id);
      busy.current = false;
      return;
    }
    busy.current = false;
    // Before the complaint was reached nothing new is known about an earlier attempt.
    const isBefore = outcome === 'other' && draft.sentVersion !== undefined;
    reopenDrafts.change(residentId, id, {
      isSending: undefined,
      sentVersion: outcome === 'unconfirmed' || isBefore ? body.version : undefined,
    });
    setFailure({ outcome, error: refusal });
    if (outcome === 'expired' || outcome === 'changed') {
      void port.reread().catch(() => undefined);
    }
  };

  const cancel = () => {
    flushSync(() => {
      setProblem(undefined);
      setFailure(undefined);
      reopenDrafts.end(residentId, id);
    });
    const button = place.current?.querySelector<HTMLElement>('button');
    (button ?? document.querySelector<HTMLElement>('main h1'))?.focus();
  };

  if (done !== undefined && !draft && (!canReopen || complaint.version <= done)) {
    return (
      <Alert kind="success" takeFocus>
        {t('reopening.done')}
      </Alert>
    );
  }
  const isOver = status === 'CLOSED' && !canReopen && reopenUntil !== undefined;
  if (!canReopen && !isOver && !draft) return null;
  return (
    <div ref={place}>
      <Stack>
        {isOver && (
          <p>{t('reopening.ended', { date: formatDay(reopenUntil, timeZone, locale) })}</p>
        )}
        {canReopen && reopenUntil && (
          <p>{t('reopening.until', { date: formatTime(reopenUntil, timeZone, locale) })}</p>
        )}
        {draft ? (
          <ReopenForm
            reason={draft.reason}
            problem={problem}
            failure={failure && failureText(t, failure)}
            isSending={draft.isSending === true}
            onChange={(reason) => reopenDrafts.change(residentId, id, { reason })}
            onSend={() => void send()}
            onCancel={cancel}
          />
        ) : (
          canReopen && (
            <Actions>
              <Button
                variant="secondary"
                onClick={() => {
                  flushSync(() => reopenDrafts.open(residentId, id));
                  place.current?.querySelector('textarea')?.focus();
                }}
              >
                {t('reopening.open')}
              </Button>
            </Actions>
          )
        )}
      </Stack>
    </div>
  );
}
