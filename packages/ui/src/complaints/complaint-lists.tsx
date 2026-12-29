import type { ComplaintHistoryItem, OwnComplaintItem } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { useId, useState, type ReactNode } from 'react';
import { Loaded, type Loadable } from '../app/loadable.tsx';
import { Button } from '../button.tsx';
import type { LinkTo } from '../objects/object-list.tsx';
import {
  Dates,
  Description,
  FailedFilesNote,
  StatusBadge,
  useObjectName,
} from './complaint-parts.tsx';
import { ContentNotes, EvidenceNote } from './public-notes.tsx';
import { PagedList } from './paged-list.tsx';
import type { Paged } from './paged.ts';
import styles from './complaints.module.css';

export interface ComplaintHistoryProps {
  readonly value: Loadable<Paged<ComplaintHistoryItem>>;
  /** Leads to the public page. */
  readonly link: LinkTo<ComplaintHistoryItem>;
  /** The evidence of a closed complaint. Rendered only when it is asked for. */
  readonly evidence: (item: ComplaintHistoryItem) => ReactNode;
  /** For a complaint of the reader: the link to its own page. Otherwise null. */
  readonly ownLink?: (item: ComplaintHistoryItem) => ReactNode;
}

/** Everything that was reported about one object: resolved first (HIS-02). */
export function ComplaintHistory({ value, link, evidence, ownLink }: ComplaintHistoryProps) {
  const { t } = useTranslation();
  const group = (title: string, items: readonly ComplaintHistoryItem[]) =>
    items.length > 0 && (
      <section className={styles.block}>
        <h3>{title}</h3>
        <ul className={`${styles.list} ${styles.cards}`} aria-label={title}>
          {items.map((item) => (
            <HistoryEntry key={item.id} {...{ item, link, evidence, ownLink }} />
          ))}
        </ul>
      </section>
    );
  return (
    <Loaded value={value} loadingText={t('complaint.loading')}>
      {(page) => (
        <PagedList page={page} empty={t('complaint.historyEmpty')}>
          {(items) => (
            <>
              {group(
                t('complaint.resolved'),
                items.filter(({ status }) => status === 'CLOSED'),
              )}
              {group(
                t('complaint.active'),
                items.filter(({ status }) => status !== 'CLOSED'),
              )}
            </>
          )}
        </PagedList>
      )}
    </Loaded>
  );
}

type HistoryEntryProps = Omit<ComplaintHistoryProps, 'value'> & {
  readonly item: ComplaintHistoryItem;
};
function HistoryEntry({ item, link, evidence, ownLink }: HistoryEntryProps) {
  const { t, i18n } = useTranslation();
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const own = ownLink?.(item);
  return (
    <li data-entry>
      <span id={id} className={styles.link}>
        {link(item, item.category.name[toLocale(i18n.language)])}
      </span>
      {own && <span className={styles.link}>{own}</span>}
      <StatusBadge status={item.status} />
      <Dates {...item} />
      {item.description !== undefined && <Description text={item.description} />}
      {item.description === undefined && !item.notShown?.content && (
        <p className={styles.note}>{t('complaint.hiddenText')}</p>
      )}
      <ContentNotes notShown={item.notShown} />
      <EvidenceNote notShown={item.notShown} />
      {(item.evidenceCount ?? 0) > 0 && (
        <Button
          variant="secondary"
          expanded={isOpen}
          describedBy={id}
          onClick={() => setOpen(!isOpen)}
        >
          {t('complaint.showEvidence')}
        </Button>
      )}
      {isOpen && evidence(item)}
    </li>
  );
}

export interface OwnComplaintsProps {
  readonly value: Loadable<Paged<OwnComplaintItem>>;
  readonly link: LinkTo<OwnComplaintItem>;
  readonly empty: string;
  /** On a page of its own, where the entries are about different objects. */
  readonly showsObject?: boolean;
  /** Every entry has its own edge. */
  readonly cards?: boolean;
}

/** Complaints of the resident who is signed in, also the rejected ones (HIS-06). */
export function OwnComplaints(props: OwnComplaintsProps) {
  const { value, link, empty, showsObject = false, cards = false } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const nameOf = useObjectName();
  return (
    <Loaded value={value} loadingText={t('complaint.loading')}>
      {(page) => (
        <PagedList page={page} empty={empty}>
          {(items) => (
            <ul
              className={`${styles.list} ${cards ? styles.cards : ''} ${showsObject ? styles.onPage : ''}`}
              aria-label={t('complaint.mine')}
            >
              {items.map((item) => (
                <li key={item.id} data-entry>
                  <span className={styles.link}>
                    {link(item, t('complaint.pageNumber', { number: item.number }))}
                  </span>
                  <span>{item.category.name[locale]}</span>
                  {showsObject && <span>{nameOf(item.object)}</span>}
                  <StatusBadge status={item.status} />
                  <Dates {...item} />
                  {item.rejection && (
                    <p>
                      {t('complaint.rejectionReason', {
                        reason: item.rejection.reason.name[locale],
                      })}
                    </p>
                  )}
                  <FailedFilesNote failed={item.failedFiles} />
                </li>
              ))}
            </ul>
          )}
        </PagedList>
      )}
    </Loaded>
  );
}
