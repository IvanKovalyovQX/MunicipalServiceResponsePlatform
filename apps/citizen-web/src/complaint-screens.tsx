import type {
  ComplaintSubscription,
  OwnComplaint,
  OwnComplaintItem,
  PublicComplaint,
} from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Loaded, type Loadable } from '@msrp/ui/app';
import {
  ComplaintView,
  Joining,
  OwnComplaints,
  SignInToSee,
  type Paged,
} from '@msrp/ui/complaints';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { ApiError } from './api.ts';
import { mapPath } from './map-location.ts';
import { returnPathFrom, withReturnPath } from './return-path.ts';
import { SitePage } from './site-header.tsx';

const useSignInPath = () => withReturnPath('/sign-in', returnPathFrom(useLocation()));

/** Any page of the resident, for somebody who is not signed in. */
export function SignInFirstScreen() {
  const { t } = useTranslation();
  const signIn = useSignInPath();
  return (
    <SitePage title={t('complaint.mine')}>
      <SignInToSee signIn={<Link to={signIn}>{t('auth.signIn')}</Link>} />
    </SitePage>
  );
}

export function MyComplaintsScreen({ value }: { value: Loadable<Paged<OwnComplaintItem>> }) {
  const { t } = useTranslation();
  return (
    <SitePage title={t('complaint.mine')}>
      <OwnComplaints
        showsObject
        value={value}
        empty={t('complaint.mineEmpty')}
        link={({ id }, content) => <Link to={`/my-complaints/${id}`}>{content}</Link>}
      />
    </SitePage>
  );
}

const isMissing = (value: Loadable<unknown>) =>
  value.status === 'error' &&
  value.error instanceof ApiError &&
  (value.error.status === 404 || value.error.status === 400);

interface OneComplaintProps<T> {
  readonly value: Loadable<T>;
  readonly title: string;
  readonly children: (complaint: T) => ReactNode;
}
/** The page and its heading stay the same while the complaint loads: they may have the focus. */
function OneComplaint<T>({ value, title, children }: OneComplaintProps<T>) {
  const { t } = useTranslation();
  return (
    <SitePage title={title}>
      {isMissing(value) ? (
        <p role="alert">{t('complaint.notFound')}</p>
      ) : (
        <Loaded value={value}>{children}</Loaded>
      )}
    </SitePage>
  );
}

/** Everything that its author may see. */
export function MyComplaintScreen({ value }: { value: Loadable<OwnComplaint> }) {
  const { t } = useTranslation();
  const title =
    value.status === 'ready'
      ? t('complaint.pageNumber', { number: value.data.number })
      : t('complaint.page');
  return (
    <OneComplaint value={value} title={title}>
      {(complaint) => (
        <>
          <ComplaintView complaint={complaint} />
          <p>
            <Link to="/my-complaints">{t('complaint.mine')}</Link>
          </p>
        </>
      )}
    </OneComplaint>
  );
}

export interface ComplaintScreenProps {
  readonly value: Loadable<PublicComplaint>;
  /** Null for a guest. */
  readonly subscription: Loadable<ComplaintSubscription> | null;
  readonly onJoin: (subscribed: boolean) => Promise<unknown>;
}

/** What everybody may see, and joining for residents. */
export function ComplaintScreen({ value, subscription, onJoin }: ComplaintScreenProps) {
  const { t } = useTranslation();
  const signIn = useSignInPath();
  const content = (complaint: PublicComplaint) => {
    const { id, status, cityId, districtId, objectId } = complaint;
    const isActive = status === 'OPEN' || status === 'IN_PROGRESS';
    return (
      <ComplaintView
        complaint={complaint}
        objectLink={(name) => <Link to={mapPath({ cityId, districtId, objectId })}>{name}</Link>}
      >
        {subscription ? (
          <Loaded value={subscription}>
            {(known) => (
              <Joining
                subscription={known}
                isActive={isActive}
                onChange={onJoin}
                ownLink={<Link to={`/my-complaints/${id}`}>{t('complaint.own')}</Link>}
              />
            )}
          </Loaded>
        ) : (
          isActive && <Link to={signIn}>{t('complaint.joinGuest')}</Link>
        )}
      </ComplaintView>
    );
  };
  return (
    <OneComplaint value={value} title={t('complaint.page')}>
      {content}
    </OneComplaint>
  );
}
