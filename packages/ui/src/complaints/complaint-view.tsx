import type { OwnComplaint, PublicComplaint } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { Block, Details, LoneLink } from '../layout.tsx';
import { Description, FailedFilesNote, StatusBadge, useObjectName } from './complaint-parts.tsx';
import { closingDates, formatDay } from './dates.ts';
import { EarlierEvidence, type EvidenceRound } from './earlier-evidence.tsx';
import { MediaGallery, type ShownFile } from './media-gallery.tsx';
import { ContentNotes, EvidenceNote } from './public-notes.tsx';
import styles from './complaints.module.css';

interface ViewProps {
  readonly complaint: PublicComplaint | OwnComplaint;
  /** Leads to the object on the map. */
  readonly objectLink?: (name: string) => ReactNode;
  /** What the reader can do with it: after the result, before what was reported. */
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
  /** The note is about all closings together: after the last files, if they are not in one place. */
  const isNoteBelow =
    status !== 'CLOSED' || (evidence.length > 0 && (complaint.earlierEvidence ?? []).length > 0);
  const evidenceNote = <EvidenceNote notShown={notShown} />;
  const hasResult =
    evidence.length > 0 || own?.closingComment || (notShown?.evidence && !isNoteBelow);
  return (
    <div className={styles.view}>
      <span>
        <StatusBadge status={status} />
      </span>
      {filesUnavailable && <p role="status">{t('complaint.filesUnavailable')}</p>}
      {own?.rejection && (
        <Block>
          <p>{t('complaint.rejectionReason', { reason: own.rejection.reason.name[locale] })}</p>
          <Comment text={own.rejection.comment} />
        </Block>
      )}
      <Block>
        <Details
          items={[
            { term: t('report.category'), value: category.name[locale] },
            {
              term: t(`object.types.${object.type}`),
              value: objectLink ? <LoneLink>{objectLink(name)}</LoneLink> : name,
            },
            { term: t('object.district'), value: object.districtName[locale] },
          ]}
        />
      </Block>
      {hasResult && (
        <Block result>
          <h2>{t('complaint.evidence')}</h2>
          {own?.closingComment && <Comment text={own.closingComment} />}
          <MediaGallery label={t('complaint.evidence')} files={evidence} hiddenMark={hiddenMark} />
          {!isNoteBelow && evidenceNote}
        </Block>
      )}
      <div className={styles.action}>{children}</div>
      <Block>
        <h2>{t('report.description')}</h2>
        {complaint.description !== undefined && <Description text={complaint.description} />}
        {own?.descriptionHidden && <p className={styles.mark}>{hiddenMark}</p>}
        {complaint.description === undefined && !notShown?.content && (
          <p className={styles.note}>{t('complaint.hiddenText')}</p>
        )}
        <ContentNotes notShown={notShown} />
        {own && <FailedFilesNote failed={own.failedFiles} />}
        <MediaGallery label={t('report.files')} files={files} hiddenMark={hiddenMark} />
      </Block>
      <Course complaint={complaint} />
      <EarlierEvidence
        rounds={complaint.earlierEvidence}
        closedAt={complaint.closedAt}
        timeZone={complaint.timeZone}
        hiddenMark={hiddenMark}
      />
      {isNoteBelow && evidenceNote}
    </div>
  );
}

/** What has happened and when, oldest first. Only the author's answer says when it was reopened. */
function Course({ complaint }: Pick<ViewProps, 'complaint'>) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { createdAt, closedAt, timeZone } = complaint;
  const rounds: readonly EvidenceRound[] = complaint.earlierEvidence ?? [];
  const closings = [...rounds.map((round) => round.closedAt), ...(closedAt ? [closedAt] : [])];
  const closing = closingDates(closings, timeZone, locale);
  const later = [
    ...closings.map((time) => ({
      time,
      text: t('complaint.resolvedOn', { date: closing(time) }),
    })),
    ...rounds.flatMap(({ reopenedAt: time }) =>
      time ? [{ time, text: t('reopening.on', { date: formatDay(time, timeZone, locale) }) }] : [],
    ),
  ].sort((one, other) => Date.parse(one.time) - Date.parse(other.time));
  return (
    <Block>
      <div className={styles.dates}>
        <p>{t('complaint.submittedOn', { date: formatDay(createdAt, timeZone, locale) })}</p>
        {later.map(({ time, text }) => (
          <p key={time}>{text}</p>
        ))}
      </div>
    </Block>
  );
}

function Comment({ text }: { text: string }) {
  const { t } = useTranslation();
  return <Details items={[{ term: t('complaint.comment'), value: <Description text={text} /> }]} />;
}
