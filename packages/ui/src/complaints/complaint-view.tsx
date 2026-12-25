import type { OwnComplaint, PublicComplaint } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { Details } from '../layout.tsx';
import {
  Dates,
  Description,
  FailedFilesNote,
  StatusBadge,
  useObjectName,
} from './complaint-parts.tsx';
import { EarlierEvidence } from './earlier-evidence.tsx';
import { MediaGallery, type ShownFile } from './media-gallery.tsx';
import { ContentNotes, EvidenceNote } from './public-notes.tsx';
import styles from './complaints.module.css';

interface ViewProps {
  readonly complaint: PublicComplaint | OwnComplaint;
  /** Leads to the object on the map. */
  readonly objectLink?: (name: string) => ReactNode;
  /** Between the facts and the content. */
  readonly children?: ReactNode;
}

/** One complaint: the public view, or the full one for its author. */
export function ComplaintView({ complaint, objectLink, children }: ViewProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const nameOf = useObjectName();
  const { status, category, object, evidence, filesUnavailable } = complaint;
  const name = nameOf(object);
  const own = 'number' in complaint ? complaint : null;
  const notShown = 'number' in complaint ? undefined : complaint.notShown;
  const files: readonly ShownFile[] = complaint.files;
  /** Only the author sees what is hidden, and is told so. */
  const hiddenMark = own ? t('visibility.notPublic') : undefined;
  return (
    <div className={styles.block}>
      <StatusBadge status={status} />
      <Dates {...complaint} />
      <Details
        items={[
          { term: t('report.category'), value: category.name[locale] },
          { term: t(`object.types.${object.type}`), value: objectLink?.(name) ?? name },
          { term: t('object.district'), value: object.districtName[locale] },
        ]}
      />
      {own?.rejection && (
        <>
          <p>{t('complaint.rejectionReason', { reason: own.rejection.reason.name[locale] })}</p>
          <Comment text={own.rejection.comment} />
        </>
      )}
      {children}
      {complaint.description !== undefined && <Description text={complaint.description} />}
      {own?.descriptionHidden && <p className={styles.mark}>{hiddenMark}</p>}
      {complaint.description === undefined && !notShown?.content && (
        <p className={styles.note}>{t('complaint.hiddenText')}</p>
      )}
      <ContentNotes notShown={notShown} />
      {own && <FailedFilesNote failed={own.failedFiles} />}
      <MediaGallery label={t('report.files')} files={files} hiddenMark={hiddenMark} />
      {(evidence.length > 0 || own?.closingComment) && (
        <section className={styles.block}>
          <h2>{t('complaint.evidence')}</h2>
          {own?.closingComment && <Comment text={own.closingComment} />}
          <MediaGallery label={t('complaint.evidence')} files={evidence} hiddenMark={hiddenMark} />
        </section>
      )}
      <EarlierEvidence
        rounds={complaint.earlierEvidence}
        closedAt={complaint.closedAt}
        timeZone={complaint.timeZone}
        hiddenMark={hiddenMark}
      />
      <EvidenceNote notShown={notShown} />
      {filesUnavailable && <p role="status">{t('complaint.filesUnavailable')}</p>}
    </div>
  );
}

function Comment({ text }: { text: string }) {
  const { t } = useTranslation();
  return <Details items={[{ term: t('complaint.comment'), value: <Description text={text} /> }]} />;
}
