import type { ComplaintSubscription, Me } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { keys, usePaged, WITH_LINKS } from './complaint-data.ts';
import {
  ComplaintScreen,
  MyComplaintScreen,
  MyComplaintsScreen,
  SignInFirstScreen,
} from './complaint-screens.tsx';
import { api, useMe } from './session.tsx';
import { SitePage } from './site-header.tsx';

function ForResident({ children }: { children: (me: Me) => ReactNode }) {
  const { t } = useTranslation();
  const me = useMe();
  if (me.data === null) return <SignInFirstScreen />;
  if (me.data) return children(me.data);
  return (
    <SitePage title={t('complaint.mine')}>
      <Loaded value={toLoadable(me)}>{() => null}</Loaded>
    </SitePage>
  );
}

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
  return <MyComplaintScreen value={toLoadable(complaint)} />;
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
  const subscriptionKey = keys.subscription(me?.id ?? '', id);
  const subscription = useQuery({
    queryKey: subscriptionKey,
    enabled: Boolean(me) && complaint.isSuccess,
    staleTime: 0,
    queryFn: ({ signal }) => api.getSubscription(id, signal),
  });
  return (
    <ComplaintScreen
      value={toLoadable(complaint)}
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
