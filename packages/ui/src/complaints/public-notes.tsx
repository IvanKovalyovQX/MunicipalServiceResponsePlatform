import type { PublicComplaint } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import styles from './complaints.module.css';

type NotShown = PublicComplaint['notShown'];

const CONTENT = {
  ALL: ['nothing'],
  DESCRIPTION: ['description'],
  FILES: ['someFiles'],
  ALL_FILES: ['allFiles'],
  DESCRIPTION_AND_FILES: ['description', 'someFiles'],
} as const;

/** That something of the resident is missing here, never why (D-14). */
export function ContentNotes({ notShown }: { notShown: NotShown }) {
  const { t } = useTranslation();
  if (!notShown?.content) return null;
  return CONTENT[notShown.content].map((note) => (
    <p key={note} className={styles.note}>
      {t(`visibility.${note}`)}
    </p>
  ));
}

export function EvidenceNote({ notShown }: { notShown: NotShown }) {
  const { t } = useTranslation();
  if (!notShown?.evidence) return null;
  const note = notShown.evidence === 'ALL' ? 'allEvidence' : 'someEvidence';
  return <p className={styles.note}>{t(`visibility.${note}`)}</p>;
}
