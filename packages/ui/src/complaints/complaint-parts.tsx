import type { ComplaintObject, ComplaintStatus, FailedFiles } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import styles from './complaints.module.css';
import { formatDay } from './dates.ts';

export const StatusBadge = ({ status }: { status: ComplaintStatus }) => {
  const { t } = useTranslation();
  return (
    <span className={`${styles.status} ${styles[status]}`}>{t(`complaint.status.${status}`)}</span>
  );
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
