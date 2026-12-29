import type { FollowedComplaint } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useId, useState } from 'react';
import { Alert } from '../alert.tsx';
import { problemText } from '../app/problem-text.ts';
import { Button } from '../button.tsx';
import { Block, Details } from '../layout.tsx';
import { StatusBadge } from './complaint-parts.tsx';
import { formatDay } from './dates.ts';
import styles from './complaints.module.css';

export interface FollowedViewProps {
  readonly complaint: FollowedComplaint;
  /** Resolves when the resident no longer follows it, and this view goes away. */
  readonly onLeave: () => Promise<unknown>;
}

/** What somebody who follows a rejected complaint of another resident may see (HIS-07). */
export function FollowedView({ complaint, onLeave }: FollowedViewProps) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const locale = toLocale(i18n.language);
  const { status, category, createdAt, rejectedAt, timeZone, reason } = complaint;
  const day = (time: string) => formatDay(time, timeZone, locale);
  const [isPending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const leave = async () => {
    setPending(true);
    setFailure(undefined);
    try {
      await onLeave();
    } catch (error) {
      setFailure(error);
    } finally {
      setPending(false);
    }
  };
  return (
    <div className={styles.view}>
      <span>
        <StatusBadge status={status} />
      </span>
      <Block>
        <p>{t('complaint.rejectionReason', { reason: reason.name[locale] })}</p>
      </Block>
      <Block>
        <Details items={[{ term: t('report.category'), value: category.name[locale] }]} />
      </Block>
      <Block>
        <div className={styles.dates}>
          <p>{t('complaint.submittedOn', { date: day(createdAt) })}</p>
          <p>{t('visibility.rejectedOn', { date: day(rejectedAt) })}</p>
        </div>
      </Block>
      <p id={id} className={styles.note}>
        {t('visibility.leaving')}
      </p>
      <div>
        <Button
          variant="secondary"
          pending={isPending}
          describedBy={id}
          onClick={() => void leave()}
        >
          {t('complaint.leave')}
        </Button>
      </div>
      {failure !== undefined && <Alert kind="error">{problemText(t, failure)}</Alert>}
    </div>
  );
}
