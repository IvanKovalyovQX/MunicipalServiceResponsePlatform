import { toLocale, useTranslation } from '@msrp/i18n';
import { Details } from '../layout.tsx';
import { Description } from './complaint-parts.tsx';
import { closingDates, formatDay } from './dates.ts';
import { MediaGallery, type ShownFile } from './media-gallery.tsx';
import styles from './complaints.module.css';

/** One earlier closing. Only its author and staff get more than the date and the files. */
export interface EvidenceRound {
  readonly closedAt: string;
  readonly files: readonly ShownFile[];
  readonly closingComment?: string;
  readonly reopenedAt?: string;
  readonly reopenReason?: string;
}

export interface EarlierEvidenceProps {
  /** Newest first. */
  readonly rounds: readonly EvidenceRound[] | undefined;
  /** The present closing, if there is one. Two of the same day are told apart by the time. */
  readonly closedAt: string | undefined;
  readonly timeZone: string;
  readonly hiddenMark?: string;
}

/** What earlier closings have shown, each with its date (D-07). */
export function EarlierEvidence(props: EarlierEvidenceProps) {
  const { rounds = [], closedAt: present, timeZone, hiddenMark } = props;
  const { t, i18n } = useTranslation();
  const day = (time: string) => formatDay(time, timeZone, toLocale(i18n.language));
  const closing = closingDates(
    [present, ...rounds.map(({ closedAt }) => closedAt)],
    timeZone,
    toLocale(i18n.language),
  );
  if (rounds.length === 0) return null;
  return (
    <section className={styles.block}>
      <h2>{t('visibility.earlier')}</h2>
      {rounds.map(({ closedAt, files, closingComment, reopenedAt, reopenReason }) => {
        const title = t('complaint.resolvedOn', { date: closing(closedAt) });
        const texts = [
          { term: t('complaint.comment'), text: closingComment },
          { term: t('reopening.reason'), text: reopenReason },
        ].flatMap(({ term, text }) =>
          text === undefined ? [] : [{ term, value: <Description text={text} /> }],
        );
        return (
          <section key={closedAt} className={styles.round}>
            <h3>{title}</h3>
            {reopenedAt && (
              <span className={styles.note}>{t('reopening.on', { date: day(reopenedAt) })}</span>
            )}
            {texts.length > 0 && <Details items={texts} />}
            <MediaGallery
              label={`${t('complaint.evidence')} · ${title}`}
              files={files}
              hiddenMark={hiddenMark}
            />
          </section>
        );
      })}
    </section>
  );
}
