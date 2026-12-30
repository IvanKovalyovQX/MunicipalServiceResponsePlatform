import type { StaffComplaintItem, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, DataList, StateMessage } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { toPaged, useObjectName } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { helpFor } from '../access.ts';
import { PortalPage, type PortalHeaderProps } from '../portal-page.tsx';
import styles from './complaints.module.css';
import { Lateness, StateDates, StateLine, StateMarks, useComplaintUnit } from './facts.tsx';
import { FilterPanel } from './filter-panel.tsx';
import { areDaysWrong, isDefault, readFilters, toQuery, type Filters } from './filters.ts';
import { keys, noneIfOff, type ComplaintsPort } from './port.ts';
import { useRefreshOnReturn } from './refresh.ts';

export interface ComplaintListProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly isUnrouted?: boolean;
  readonly onLanguage?: PortalHeaderProps['onLanguage'];
}

/** What a card returns to. */
export interface CardOrigin {
  readonly from: string;
}

/** "Complaints" or "Unrouted". The filters stay in the address. */
export function ComplaintList({ me, port, isUnrouted = false, onLanguage }: ComplaintListProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useSearchParams();
  const filters = readFilters(query, me.role, isUnrouted);
  const change = (next: Filters) => setQuery(toQuery(next), { replace: true });
  return (
    <PortalPage
      broad
      me={me}
      onLanguage={onLanguage}
      help={helpFor(me.role, isUnrouted ? '/complaints/unrouted' : '/complaints')}
      title={t(isUnrouted ? 'queue.unrouted' : 'queue.title')}
    >
      {isUnrouted && (
        <p>{t(me.role === 'PORTAL_ADMIN' ? 'queue.unroutedIntro' : 'queue.unroutedIntroView')}</p>
      )}
      {filters ? (
        <FilteredList
          // The other list starts with a closed panel.
          key={String(isUnrouted)}
          {...{ me, port, isUnrouted, filters }}
          onChange={change}
        />
      ) : (
        <StateMessage
          kind="error"
          text={t('queue.badFilters')}
          action={{
            label: t('queue.filter.clear'),
            onClick: () => {
              document.querySelector<HTMLElement>('main h1')?.focus();
              change({});
            },
          }}
        />
      )}
    </PortalPage>
  );
}

interface FilteredListProps extends Required<Omit<ComplaintListProps, 'onLanguage'>> {
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
}

function FilteredList({ me, port, isUnrouted, filters, onChange }: FilteredListProps) {
  const { t } = useTranslation();
  const status = useRef<HTMLParagraphElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const daysWrong = areDaysWrong(filters);
  const own = toQuery(filters);
  const query = isUnrouted ? [own, 'unrouted=true'].filter(Boolean).join('&') : own;
  const found = useInfiniteQuery({
    queryKey: keys.list(me.id, query),
    enabled: !daysWrong,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => port.listComplaints(query, pageParam, signal),
    getNextPageParam: ({ nextCursor }) => nextCursor,
  });
  const read = () => found.refetch({ cancelRefetch: false });
  useRefreshOnReturn(() => {
    if (!daysWrong) void read();
  });

  const [refreshes, setRefreshes] = useState({ count: 0, isRunning: false });
  const [refreshError, setRefreshError] = useState<unknown>();
  const refresh = async () => {
    if (daysWrong) return;
    setRefreshes(({ count }) => ({ count, isRunning: true }));
    setRefreshError(undefined);
    const { error } = await read();
    if (error) setRefreshError(error);
    setRefreshes(({ count }) => ({ count: count + 1, isRunning: false }));
  };

  const paged = toPaged(found);
  const page = !daysWrong && paged.status === 'ready' ? paged.data : null;
  const count = page?.items.length ?? 0;
  const wanted = useRef<number>(null);
  useLayoutEffect(() => {
    if (wanted.current === null || count <= wanted.current) return;
    // The reader goes on with the first new entry.
    list.current?.querySelectorAll<HTMLElement>('[data-entry] a')[wanted.current]?.focus();
    wanted.current = null;
  }, [count]);

  let news = '';
  if (page) {
    if (count > 0) news = t('queue.shown', { number: count });
    else news = t(isDefault(filters) ? 'queue.empty' : 'queue.noMatch');
  } else if (daysWrong) news = t('queue.filter.dates');
  else if (paged.status === 'loading') news = t('common.loading');
  const isBadFilter =
    paged.status === 'error' && paged.error instanceof ApiError && paged.error.status === 400;

  return (
    <>
      <FilterPanel
        {...{ me, port, isUnrouted, filters }}
        onChange={(next) => {
          setRefreshError(undefined);
          onChange(next);
        }}
      />
      <Actions>
        <Button
          variant="secondary"
          pending={refreshes.isRunning}
          unavailable={daysWrong}
          onClick={() => void refresh()}
        >
          {t('queue.refresh')}
        </Button>
        {!isDefault(filters) && (
          <Button
            variant="secondary"
            onClick={() => {
              // The button disappears.
              status.current?.focus();
              onChange({});
            }}
          >
            {t('queue.filter.clear')}
          </Button>
        )}
      </Actions>
      <p role="status" ref={status} tabIndex={-1} className={styles.note}>
        {/* A new element is read out also when the number is the same as before. */}
        <span key={refreshes.count}>{news}</span>
      </p>
      {refreshError !== undefined && <Alert kind="error">{problemText(t, refreshError)}</Alert>}
      {!daysWrong && paged.status === 'error' && (
        <StateMessage
          kind="error"
          text={isBadFilter ? t('queue.badFilters') : problemText(t, paged.error)}
          action={
            isBadFilter
              ? undefined
              : {
                  label: t('state.retry'),
                  onClick: () => {
                    status.current?.focus();
                    paged.retry();
                  },
                }
          }
        />
      )}
      {found.data?.pages.some(({ unitsUnavailable }) => unitsUnavailable) && (
        <p className={styles.note}>{t('queue.card.noNames')}</p>
      )}
      {page && count > 0 && (
        <Entries
          {...{ me, port, list, isUnrouted }}
          items={page.items}
          // When the list was read, so the page does not change by itself.
          now={found.dataUpdatedAt}
        />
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
    </>
  );
}

interface EntriesProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly items: readonly StaffComplaintItem[];
  readonly isUnrouted: boolean;
  readonly list: RefObject<HTMLDivElement | null>;
  readonly now: number;
}
function Entries({ me, port, items, isUnrouted, list, now }: EntriesProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const nameOf = useObjectName();
  const unitText = useComplaintUnit();
  // After a transfer a complaint can be in another district than its object.
  const cityIds = [...new Set(items.map(({ cityId }) => cityId))];
  const districts = useQueries({
    queries: cityIds.map((cityId) => ({
      queryKey: keys.districts(cityId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        noneIfOff(port.listDistricts(cityId, signal)),
    })),
  }).flatMap(({ data }) => data ?? []);
  const showsUnit = !isUnrouted && (me.role !== 'EXECUTOR' || me.units.length > 1);
  const origin: CardOrigin = { from: pathname + search };
  const link = ({ id, number }: StaffComplaintItem) => (
    <Link to={`/complaints/${id}`} state={origin}>
      {t('complaint.pageNumber', { number })}
    </Link>
  );
  const place = ({ category, object, districtId, unit }: StaffComplaintItem) => {
    const district = districts.find(({ id }) => id === districtId)?.name ?? object.districtName;
    return (
      <>
        <span>{category.name[locale]}</span>
        <span>{nameOf(object)}</span>
        <span>{district[locale]}</span>
        {showsUnit && <span>{unitText(unit)}</span>}
      </>
    );
  };
  const whose = ({ assigned }: StaffComplaintItem) =>
    assigned !== 'NONE' && <strong>{t(`queue.assigned.${assigned}`)}</strong>;
  return (
    <DataList
      place={list}
      label={t(isUnrouted ? 'queue.unrouted' : 'queue.title')}
      order={t('list.priorityFirst')}
      columns={[t('complaint.page'), t('queue.filter.status'), t('list.place'), t('list.dates')]}
      items={items}
      cells={(item) => [
        <>
          {link(item)}
          {whose(item)}
        </>,
        <StateMarks facts={item} />,
        place(item),
        <>
          <StateDates facts={item} />
          <Lateness facts={item} now={now} />
        </>,
      ]}
      card={(item) => (
        <>
          {link(item)}
          <StateLine facts={item} />
          <Lateness facts={item} now={now} />
          {place(item)}
          {whose(item)}
        </>
      )}
      onOpen={({ id }) => void navigate(`/complaints/${id}`, { state: origin })}
    />
  );
}
