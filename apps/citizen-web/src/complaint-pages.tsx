import type { ComplaintSubscription, Me } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { focusHeading } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { ApiError } from './api.ts';
import { useCityLanguage } from './city-language.ts';
import { keys, usePaged, WITH_LINKS } from './complaint-data.ts';
import {
  ComplaintScreen,
  MyComplaintScreen,
  MyComplaintsScreen,
  SignInFirstScreen,
} from './complaint-screens.tsx';
import { useCities } from './map-data.tsx';
import { Reopening, type ReopenPort } from './reopening.tsx';
import { api, useMe, useSessionWatch } from './session.tsx';
import { SitePage } from './site-header.tsx';

function ForResident({ children }: { children: (me: Me) => ReactNode }) {
  const { t } = useTranslation();
  const me = useMe();
  const wasSignedIn = useRef(false);
  useEffect(() => {
    if (me.data === undefined) return;
    // What had the focus is gone together with the page of the resident (AC-NFR-03).
    const isLost = wasSignedIn.current && document.activeElement === document.body;
    wasSignedIn.current = me.data !== null;
    const heading = document.querySelector<HTMLElement>('main h1');
    if (me.data === null && isLost && heading) focusHeading(heading);
  }, [me.data]);
  if (me.data === null) return <SignInFirstScreen />;
  if (me.data) return children(me.data);
  return (
    <SitePage reading title={t('complaint.mine')}>
      <Loaded value={toLoadable(me)}>{() => null}</Loaded>
    </SitePage>
  );
}

/** A complaint that is rejected leaves the public page at once (AC-52). */
const GONE = { dropWhenGone: true };

export const MyComplaintsPage = () => (
  <ForResident>{({ id }) => <MyComplaints key={id} residentId={id} />}</ForResident>
);
function MyComplaints({ residentId }: { residentId: string }) {
  const own = usePaged({
    queryKey: keys.own(residentId, null),
    read: (cursor, signal) => api.ownComplaints(null, cursor, signal),
  });
  return <MyComplaintsScreen value={own} />;
}

export function MyComplaintPage() {
  const { id = '' } = useParams();
  return <ForResident>{(me) => <MyComplaint residentId={me.id} id={id} />}</ForResident>;
}
function MyComplaint({ residentId, id }: { residentId: string; id: string }) {
  const complaint = useQuery({
    ...WITH_LINKS,
    queryKey: keys.ownPage(residentId, id),
    queryFn: ({ signal }) => api.getOwnComplaint(id, signal),
  });
  const queryClient = useQueryClient();
  const watch = useSessionWatch();
  const port: ReopenPort = {
    reopen: (...request) => watch(() => api.reopen(...request)),
    reread: async () => {
      // Without this a failed read would give the old answer, as if nothing had changed.
      const { data } = await complaint.refetch({ throwOnError: true });
      // Lists and the public page show it as well.
      void queryClient.invalidateQueries({ queryKey: ['complaints'], refetchType: 'none' });
      return data;
    },
  };
  return (
    <MyComplaintScreen
      value={toLoadable(complaint, GONE)}
      reopening={(known) => <Reopening residentId={residentId} complaint={known} port={port} />}
    />
  );
}

export function ComplaintPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const complaint = useQuery({
    ...WITH_LINKS,
    queryKey: keys.page(id),
    queryFn: ({ signal }) => api.getComplaint(id, signal),
  });
  const cities = useCities();
  const cityId = complaint.data?.cityId;
  useCityLanguage(
    cities.status === 'ready' ? cities.data.find((city) => city.id === cityId) : undefined,
  );
  const subscriptionKey = keys.subscription(me?.id ?? '', id);
  const subscription = useQuery({
    queryKey: subscriptionKey,
    enabled: Boolean(me) && complaint.isSuccess,
    staleTime: 0,
    queryFn: ({ signal }) => api.getSubscription(id, signal),
  });
  const isMissing = complaint.error instanceof ApiError && complaint.error.status === 404;
  const followedKey = keys.followed(me?.id ?? '', id);
  const followed = useQuery({
    queryKey: followedKey,
    enabled: Boolean(me) && isMissing,
    staleTime: 0,
    queryFn: ({ signal }) => api.getFollowedComplaint(id, signal),
  });
  return (
    <ComplaintScreen
      followed={me ? toLoadable(followed, GONE) : null}
      isGuest={me === null}
      onLeave={async () => {
        await api.setSubscribed(id, false);
        // Asked again from the beginning: a refusal alone would leave the old answer here.
        await queryClient.resetQueries({ queryKey: followedKey });
        // The button that was pressed is gone together with the view.
        document.querySelector<HTMLElement>('main h1')?.focus();
      }}
      value={toLoadable(complaint, GONE)}
      subscription={me ? toLoadable(subscription) : null}
      onJoin={async (subscribed) => {
        await api.setSubscribed(id, subscribed);
        queryClient.setQueryData<ComplaintSubscription>(subscriptionKey, {
          ...{ own: false, subscribed },
        });
      }}
    />
  );
}
