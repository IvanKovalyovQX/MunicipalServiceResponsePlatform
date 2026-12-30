import type { StaffComplaint, StaffComplaintLogEntry } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Block } from '@msrp/ui';
import { Description, formatTime } from '@msrp/ui/complaints';
import styles from './complaints.module.css';
import { useComplaintUnit, useFileName } from './facts.tsx';

/** Who did what and when, oldest first. A resident is never named (PRV-03). */
export function ComplaintHistory({ card }: { card: StaffComplaint }) {
  const { log, timeZone } = card;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const unitText = useComplaintUnit();
  const fileName = useFileName(card);
  const titleOf = ({ action, cause }: StaffComplaintLogEntry) => {
    if (action === 'reopen') return t('reopening.byResident');
    if (action === 'moderate') return t('moderation.decision');
    return t(`queue.log.${cause ?? action}`);
  };
  const actorOf = ({ actor, name }: StaffComplaintLogEntry) => {
    if (actor === 'RESIDENT') return null;
    return actor === 'SYSTEM' ? t('queue.log.system') : (name ?? t('queue.log.staff'));
  };
  return (
    <Block>
      <h2>{t('queue.label.history')}</h2>
      <ol className={styles.history} aria-label={t('queue.label.history')}>
        {log.map((entry, index) => {
          const { at, category, district, unit, reason, comment, evidenceCount } = entry;
          const { changes = [], reopenReason } = entry;
          const actor = actorOf(entry);
          return (
            // Entries are only ever added at the end.
            <li key={index}>
              <strong>{titleOf(entry)}</strong>
              <span className={styles.note}>
                {formatTime(at, timeZone, locale)}
                {actor && ` · ${actor}`}
              </span>
              {category && (
                <span>
                  {t('queue.log.category', {
                    from: category.from[locale],
                    to: category.to[locale],
                  })}
                </span>
              )}
              {district && (
                <span>
                  {t('queue.log.district', {
                    from: district.from[locale],
                    to: district.to[locale],
                  })}
                </span>
              )}
              {unit && (
                <span>
                  {t('queue.log.unit', { from: unitText(unit.from), to: unitText(unit.to) })}
                </span>
              )}
              {reason && <span>{reason.name[locale]}</span>}
              {evidenceCount !== undefined && (
                <span>{t('queue.log.files', { number: evidenceCount })}</span>
              )}
              {changes.map(({ target, fileId, from, to }) => (
                <span key={fileId ?? target}>
                  {t('moderation.change', {
                    name: fileId ? fileName(fileId) : t('queue.label.description'),
                    from: t(`moderation.state.${from}`),
                    to: t(`moderation.state.${to}`),
                  })}
                </span>
              ))}
              {comment && <Description text={comment} />}
              {reopenReason && <Description text={reopenReason} />}
            </li>
          );
        })}
      </ol>
    </Block>
  );
}
