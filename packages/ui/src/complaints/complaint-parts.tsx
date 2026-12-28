import type { ComplaintObject, ComplaintStatus, FailedFiles } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Badge, type BadgeProps } from '../badge.tsx';
import styles from './complaints.module.css';
import { formatDay } from './dates.ts';

const LOOKS = {
  OPEN: { tone: 'waiting', icon: 'clock' },
  IN_PROGRESS: { tone: 'progress', icon: 'tool' },
  CLOSED: { tone: 'resolved', icon: 'check' },
  REJECTED: { tone: 'rejected', icon: 'cross' },
} as const satisfies Record<ComplaintStatus, Omit<BadgeProps, 'children'>>;

export const StatusBadge = ({ status }: { status: ComplaintStatus }) => {
  const { t } = useTranslation();
  return <Badge {...LOOKS[status]}>{t(`complaint.status.${status}`)}</Badge>;
};

export interface Dated {
  readonly createdAt: string;
  readonly closedAt?: string;
  readonly timeZone: string;
}

/** When it was submitted and, for a closed one, resolved. */
export function Dates({ createdAt, closedAt, timeZone }: Dated) {
  const { t, i18n } = useTranslation();
  const day = (time: string) => formatDay(time, timeZone, toLocale(i18n.language));
  return (
    <span className={styles.note}>
      {t('complaint.submittedOn', { date: day(createdAt) })}
      {closedAt && ` · ${t('complaint.resolvedOn', { date: day(closedAt) })}`}
    </span>
  );
}

export function useObjectName() {
  const locale = toLocale(useTranslation().i18n.language);
  return ({ title, detail }: ComplaintObject) =>
    [title[locale], detail?.[locale]].filter(Boolean).join(', ');
}

/** The text of the resident as it was typed. */
export const Description = ({ text }: { text: string }) => <p className={styles.text}>{text}</p>;

export function FailedFilesNote({ failed }: { failed: FailedFiles }) {
  const { t } = useTranslation();
  if (failed === 'NONE') return null;
  return (
    <p className={styles.failed}>
      {t(failed === 'ALL' ? 'complaint.allFailed' : 'complaint.someFailed')}
    </p>
  );
}
