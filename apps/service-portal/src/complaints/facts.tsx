import type { StaffComplaint, StaffComplaintItem, StaffComplaintUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { closingDates, Dates, fileName, formatTime, StatusBadge } from '@msrp/ui/complaints';
import { useUnitText } from '../unit-lines.tsx';
import styles from './complaints.module.css';

type Facts = Pick<
  StaffComplaintItem,
  'status' | 'isPriority' | 'reopened' | 'createdAt' | 'closedAt' | 'dueAt' | 'timeZone'
>;

/** Status and priority in words, and the dates of the city. */
export function StateLine({ facts }: { facts: Facts }) {
  const { t, i18n } = useTranslation();
  const date = formatTime(facts.dueAt, facts.timeZone, toLocale(i18n.language));
  return (
    <>
      <span className={styles.row}>
        <StatusBadge status={facts.status} />
        {facts.reopened && <strong>{t('reopening.mark')}</strong>}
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

/** Names a file of a complaint as its lists do. For evidence also says of which closing it is. */
export function useFileName(card: StaffComplaint): (id: string) => string {
  const { t, i18n } = useTranslation();
  const rounds = [
    { closedAt: card.closedAt, files: card.evidence },
    ...card.earlierEvidence.map(({ closedAt, files }) => ({ closedAt, files })),
  ];
  const date = closingDates(
    rounds.map(({ closedAt }) => closedAt),
    card.timeZone,
    toLocale(i18n.language),
  );
  return (id) => {
    const own = card.files.find((file) => file.id === id);
    if (own) return fileName(t, card.files, own);
    for (const { closedAt, files } of rounds) {
      const file = files.find((it) => it.id === id);
      if (!file) continue;
      const round = closedAt && t('complaint.resolvedOn', { date: date(closedAt) });
      return [t('queue.label.evidence'), round, fileName(t, files, file)]
        .filter(Boolean)
        .join(' · ');
    }
    return t('queue.label.files');
  };
}
