import type { ComplaintSubscription, SimilarComplaint } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { useId, useState, type ReactNode } from 'react';
import { Alert } from '../alert.tsx';
import { problemText } from '../app/problem-text.ts';
import { Loaded, type Loadable } from '../app/loadable.tsx';
import { Button } from '../button.tsx';
import { ApiError } from '../http.ts';
import { LoneLink } from '../layout.tsx';
import { Dates, Description, StatusBadge } from './complaint-parts.tsx';
import { ContentNotes } from './public-notes.tsx';
import { PagedList } from './paged-list.tsx';
import type { Paged } from './paged.ts';
import styles from './complaints.module.css';

export interface JoiningProps {
  readonly subscription: ComplaintSubscription;
  /** Only waiting complaints and those in progress can be joined. Leaving is always possible. */
  readonly isActive: boolean;
  /** Resolves when the new state is saved and `subscription` shows it. */
  readonly onChange: (subscribed: boolean) => Promise<unknown>;
  /** For an own complaint: a link to its own page. */
  readonly ownLink?: ReactNode;
  /** What the button belongs to, where there are several. */
  readonly describedBy?: string;
}

/** Following a complaint of somebody else about the same problem (CMP-06). */
export function Joining({ subscription, isActive, onChange, ownLink, describedBy }: JoiningProps) {
  const { t } = useTranslation();
  const [isPending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const { own, subscribed } = subscription;
  if (own) return ownLink ? <LoneLink>{ownLink}</LoneLink> : <p>{t('complaint.own')}</p>;
  const change = async () => {
    setPending(true);
    setFailure(undefined);
    try {
      await onChange(!subscribed);
    } catch (error) {
      setFailure(error);
    } finally {
      setPending(false);
    }
  };
  // It was closed or rejected after the page had been read.
  const isOver =
    failure instanceof ApiError && (failure.code === 'CONFLICT' || failure.code === 'NOT_FOUND');
  return (
    <div className={styles.block}>
      <p role="status" className={styles.live}>
        {subscribed && t('complaint.joined')}
      </p>
      {(subscribed || isActive) && (
        <Button
          variant="secondary"
          pending={isPending}
          describedBy={describedBy}
          onClick={() => void change()}
        >
          {t(subscribed ? 'complaint.leave' : 'complaint.join')}
        </Button>
      )}
      {failure !== undefined && (
        <Alert kind="error">{isOver ? t('complaint.notActive') : problemText(t, failure)}</Alert>
      )}
    </div>
  );
}

export interface SimilarComplaintsProps {
  readonly value: Loadable<Paged<SimilarComplaint>>;
  readonly onChange: (item: SimilarComplaint, subscribed: boolean) => Promise<unknown>;
}

/** Shown before sending: the problem may be known already (CMP-05). Without any, shows nothing. */
export function SimilarComplaints({ value, onChange }: SimilarComplaintsProps) {
  const { t } = useTranslation();
  if (value.status === 'ready' && value.data.items.length === 0) return null;
  return (
    <section className={styles.block}>
      <h3>{t('complaint.active')}</h3>
      <Loaded value={value} loadingText={t('complaint.loading')}>
        {(page) => (
          <PagedList page={page} empty="">
            {(items) => (
              <ul className={`${styles.list} ${styles.cards}`} aria-label={t('complaint.active')}>
                {items.map((item) => (
                  <SimilarEntry
                    key={item.id}
                    item={item}
                    onChange={(subscribed) => onChange(item, subscribed)}
                  />
                ))}
              </ul>
            )}
          </PagedList>
        )}
      </Loaded>
    </section>
  );
}

interface SimilarEntryProps {
  readonly item: SimilarComplaint;
  readonly onChange: (subscribed: boolean) => Promise<unknown>;
}
function SimilarEntry({ item, onChange }: SimilarEntryProps) {
  const id = useId();
  return (
    <li>
      <span id={id} className={styles.block}>
        <StatusBadge status={item.status} />
        <Dates {...item} />
      </span>
      {item.description !== undefined && <Description text={item.description} />}
      <ContentNotes notShown={item.notShown} />
      <Joining subscription={item} isActive onChange={onChange} describedBy={id} />
    </li>
  );
}
