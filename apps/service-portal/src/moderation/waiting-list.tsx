import type { ModerationItem, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, StateMessage } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { Dates, StatusBadge, toPaged, useObjectName } from '@msrp/ui/complaints';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { helpFor } from '../access.ts';
import type { CardOrigin } from '../complaints/complaint-list.tsx';
import styles from '../complaints/complaints.module.css';
import { keys, type ComplaintsPort } from '../complaints/port.ts';
import { useRefreshOnReturn } from '../complaints/refresh.ts';
import { PortalPage, type PortalHeaderProps } from '../portal-page.tsx';
import { waitingFor } from './decision.ts';

const ORIGIN: CardOrigin = { from: '/moderation' };

export interface WaitingListProps {
  readonly me: StaffMe;
  readonly port: Pick<ComplaintsPort, 'listModeration'>;
  readonly onLanguage?: PortalHeaderProps['onLanguage'];
}

/** What waits for a decision of the portal admin, oldest first (PRV-04). */
export function WaitingList({ me, port, onLanguage }: WaitingListProps) {
  const { t } = useTranslation();
  const status = useRef<HTMLParagraphElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const found = useInfiniteQuery({
    queryKey: keys.moderation(me.id),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => port.listModeration(pageParam, signal),
    getNextPageParam: ({ nextCursor }) => nextCursor,
  });
  const read = () => found.refetch({ cancelRefetch: false });
  useRefreshOnReturn(read);
  const [refreshes, setRefreshes] = useState({ count: 0, isRunning: false });
  const [refreshError, setRefreshError] = useState<unknown>();
  const refresh = async () => {
    setRefreshes(({ count }) => ({ count, isRunning: true }));
    setRefreshError(undefined);
    const { error } = await read();
    if (error) setRefreshError(error);
    setRefreshes(({ count }) => ({ count: count + 1, isRunning: false }));
  };

  const paged = toPaged(found);
  const page = paged.status === 'ready' ? paged.data : null;
  const count = page?.items.length ?? 0;
  const wanted = useRef<number>(null);
  useLayoutEffect(() => {
    if (wanted.current === null || count <= wanted.current) return;
    // The reader goes on with the first new entry.
    list.current?.querySelectorAll<HTMLElement>('[data-entry] a')[wanted.current]?.focus();
    wanted.current = null;
  }, [count]);

  let news = '';
  if (page) news = count > 0 ? t('queue.shown', { number: count }) : t('moderation.empty');
  else if (paged.status === 'loading') news = t('common.loading');
  return (
    <PortalPage
      wide
      role={me.role}
      onLanguage={onLanguage}
      help={helpFor(me.role, '/moderation')}
      title={t('queue.label.moderation')}
    >
      <p>{t('moderation.intro')}</p>
      <Actions>
        <Button variant="secondary" pending={refreshes.isRunning} onClick={() => void refresh()}>
          {t('queue.refresh')}
        </Button>
      </Actions>
      <p role="status" ref={status} tabIndex={-1} className={styles.note}>
        {/* A new element is read out also when the number is the same as before. */}
        <span key={refreshes.count}>{news}</span>
      </p>
      {refreshError !== undefined && page && (
        <Alert kind="error">{problemText(t, refreshError)}</Alert>
      )}
      {paged.status === 'error' && (
        <StateMessage
          kind="error"
          text={problemText(t, paged.error)}
          action={{
            label: t('state.retry'),
            onClick: () => {
              status.current?.focus();
              paged.retry();
            },
          }}
        />
      )}
      {page && count > 0 && (
        <ul ref={list} className={styles.list} aria-label={t('queue.label.moderation')}>
          {page.items.map((item) => (
            <Entry key={item.id} item={item} now={found.dataUpdatedAt} />
          ))}
        </ul>
      )}
      {page?.moreFailed && <Alert kind="error">{problemText(t, found.error)}</Alert>}
      {page?.hasMore && (
        <Actions>
          <Button
            variant="secondary"
            pending={page.isLoadingMore}
            onClick={() => {
              wanted.current = count;
              page.onMore();
            }}
          >
            {t('complaint.more')}
          </Button>
        </Actions>
      )}
    </PortalPage>
  );
}

/** `now` is when the list was read, so the page does not change by itself. */
function Entry({ item, now }: { item: ModerationItem; now: number }) {
  const { t, i18n } = useTranslation();
  const nameOf = useObjectName();
  const { id, number, status, category, object, createdAt, filesProcessing } = item;
  const waiting = waitingFor(createdAt, now);
  return (
    <li data-entry className={styles.entry}>
      <Link to={`/complaints/${id}`} state={ORIGIN}>
        {t('complaint.pageNumber', { number })}
      </Link>
      <StatusBadge status={status} />
      <Dates {...item} />
      <span>{t(`moderation.${waiting.unit}`, { number: waiting.number })}</span>
      <span>{category.name[toLocale(i18n.language)]}</span>
      <span>{nameOf(object)}</span>
      {filesProcessing && <strong>{t('moderation.filesProcessing')}</strong>}
    </li>
  );
}
