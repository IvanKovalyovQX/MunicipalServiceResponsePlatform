import type { StaffComplaint } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Announcement, Block, Details } from '@msrp/ui';
import { Description, EarlierEvidence, MediaGallery, useObjectName } from '@msrp/ui/complaints';
import styles from './complaints.module.css';
import { StateLine, useComplaintUnit } from './facts.tsx';
import { districtOf } from './place-fields.tsx';

/** What is only read on the page of a complaint, part by part. */
interface PartProps {
  readonly card: StaffComplaint;
}

export interface Refreshes {
  readonly count: number;
  readonly isRunning: boolean;
  /** What the last one that a person asked for has brought. */
  readonly found?: StaffComplaint;
}
interface StateProps extends PartProps {
  /** Changes when the person has asked for the present state, which is then read out. */
  readonly refreshes: Refreshes;
}
export function State({ card, refreshes }: StateProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const nameOf = useObjectName();
  const unitText = useComplaintUnit();
  const { assignee, assigned } = card;
  let who = t('queue.assigned.NONE');
  if (assigned === 'ME') who = t('queue.assigned.ME');
  else if (assigned === 'OTHER') who = assignee?.name ?? t('queue.assigned.unknown');
  return (
    <Block>
      <div className={styles.block} data-state>
        <StateLine facts={card} />
      </div>
      <Announcement>
        {/* Only what a person asked for, and only while it is true. After an action its result is
            read out already. */}
        {refreshes.found === card && (
          <div key={refreshes.count}>
            <StateLine facts={card} />
          </div>
        )}
      </Announcement>
      <Details
        items={[
          { term: t('queue.filter.category'), value: card.category.name[locale] },
          { term: t('queue.label.object'), value: nameOf(card.object) },
          { term: t('queue.filter.district'), value: districtOf(card)[locale] },
          { term: t('queue.label.unit'), value: unitText(card.unit) },
          { term: t('queue.label.assignee'), value: who },
          {
            term: t('queue.label.moderation'),
            value: t(`queue.moderation.${card.moderationStatus}`),
          },
          { term: t('queue.label.subscribers'), value: card.subscriberCount },
        ]}
      />
      {(card.namesUnavailable || card.unitsUnavailable) && (
        <p className={styles.note}>{t('queue.card.noNames')}</p>
      )}
    </Block>
  );
}

export function Rejection({ card: { rejection } }: PartProps) {
  const { t, i18n } = useTranslation();
  if (!rejection) return null;
  const reason = rejection.reason.name[toLocale(i18n.language)];
  return (
    <Block>
      <p>{t('complaint.rejectionReason', { reason })}</p>
      <Description text={rejection.comment} />
    </Block>
  );
}

/** What the resident has written and sent. */
export function Reported({ card }: PartProps) {
  const { t } = useTranslation();
  const hiddenMark = t('moderation.state.HIDDEN');
  return (
    <Block>
      <h2>{t('queue.label.description')}</h2>
      <Description text={card.description} />
      {card.moderationStatus === 'TEXT_HIDDEN' && <p className={styles.mark}>{hiddenMark}</p>}
      <h2>{t('queue.label.files')}</h2>
      <MediaGallery label={t('queue.label.files')} files={card.files} hiddenMark={hiddenMark} />
      {card.filesUnavailable && <p className={styles.note}>{t('complaint.filesUnavailable')}</p>}
    </Block>
  );
}

export function Evidence({ card: { status, evidence, closingComment } }: PartProps) {
  const { t } = useTranslation();
  if (evidence.length === 0 && !closingComment) return null;
  return (
    <Block result={status === 'CLOSED'}>
      <h2>{t('queue.label.evidence')}</h2>
      {closingComment && <Description text={closingComment} />}
      <MediaGallery
        label={t('queue.label.evidence')}
        files={evidence}
        hiddenMark={t('moderation.state.HIDDEN')}
      />
    </Block>
  );
}

export function Earlier({ card }: PartProps) {
  const { t } = useTranslation();
  return (
    <EarlierEvidence
      rounds={card.earlierEvidence}
      closedAt={card.closedAt}
      timeZone={card.timeZone}
      hiddenMark={t('moderation.state.HIDDEN')}
    />
  );
}
