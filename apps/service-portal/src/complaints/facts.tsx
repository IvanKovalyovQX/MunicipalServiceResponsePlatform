import type { StaffComplaintItem, StaffComplaintUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Dates, formatDay, StatusBadge } from '@msrp/ui/complaints';
import { useUnitText } from '../unit-lines.tsx';
import styles from './complaints.module.css';

type Facts = Pick<
  StaffComplaintItem,
  'status' | 'isPriority' | 'createdAt' | 'closedAt' | 'dueAt' | 'timeZone'
>;

/** Status and priority in words, and the dates of the city. */
export function StateLine({ facts }: { facts: Facts }) {
  const { t, i18n } = useTranslation();
  const date = formatDay(facts.dueAt, facts.timeZone, toLocale(i18n.language));
  return (
    <>
      <span className={styles.row}>
        <StatusBadge status={facts.status} />
        {facts.isPriority && (
          <span className={styles.priority}>
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
              <path d="M3 1v14M3 2h10l-3 3.5L13 9H3" fill="currentColor" stroke="currentColor" />
            </svg>
            {t('queue.label.priority')}
          </span>
        )}
      </span>
      <Dates {...facts} />
      <span className={styles.note}>{t('queue.label.deadline', { date })}</span>
    </>
  );
}

/** Writes a unit out, also one that is missing, inactive or cannot be named right now. */
export function useComplaintUnit(): (unit: StaffComplaintUnit | null) => string {
  const { t } = useTranslation();
  const text = useUnitText();
  return (unit) => {
    if (!unit) return t('queue.log.noUnit');
    if (!unit.name) return t('queue.assigned.unknown');
    return text({ id: unit.id, name: unit.name, inactive: unit.active === false });
  };
}
