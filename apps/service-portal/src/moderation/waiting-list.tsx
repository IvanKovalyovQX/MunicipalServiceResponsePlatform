import type { ModerationItem, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, DataList, StateMessage } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { Dates, StatusBadge, toPaged, useObjectName } from '@msrp/ui/complaints';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router';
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
  const list = useRef<HTMLDivElement>(null);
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
      broad
      me={me}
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
      {page && count > 0 && <Entries items={page.items} list={list} now={found.dataUpdatedAt} />}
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

interface EntriesProps {
  readonly items: readonly ModerationItem[];
  readonly list: RefObject<HTMLDivElement | null>;
  /** When the list was read, so the page does not change by itself. */
  readonly now: number;
}
function Entries({ items, list, now }: EntriesProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const nameOf = useObjectName();
  const link = ({ id, number }: ModerationItem) => (
    <Link to={`/complaints/${id}`} state={ORIGIN}>
      {t('complaint.pageNumber', { number })}
    </Link>
  );
  const dates = (item: ModerationItem) => {
    const { unit, number } = waitingFor(item.createdAt, now);
    return (
      <>
        <Dates {...item} />
        <span>{t(`moderation.${unit}`, { number })}</span>
      </>
    );
  };
  const place = ({ category, object }: ModerationItem) => (
    <>
      <span>{category.name[toLocale(i18n.language)]}</span>
      <span>{nameOf(object)}</span>
    </>
  );
  const files = ({ filesProcessing }: ModerationItem) =>
    filesProcessing && <strong>{t('moderation.filesProcessing')}</strong>;
  return (
    <DataList
      place={list}
      label={t('queue.label.moderation')}
      order={t('list.oldestFirst')}
      columns={[t('complaint.page'), t('queue.filter.status'), t('list.place'), t('list.dates')]}
      items={items}
      cells={(item) => [
        link(item),
        <>
          <StatusBadge status={item.status} />
          {files(item)}
        </>,
        place(item),
        dates(item),
      ]}
      card={(item) => (
        <>
          {link(item)}
          <StatusBadge status={item.status} />
          {dates(item)}
          {place(item)}
          {files(item)}
        </>
      )}
      onOpen={({ id }) => void navigate(`/complaints/${id}`, { state: ORIGIN })}
    />
  );
}
