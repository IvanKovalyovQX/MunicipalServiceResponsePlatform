import type {
  ComplaintSubscription,
  FollowedComplaint,
  OwnComplaint,
  OwnComplaintItem,
  PublicComplaint,
} from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { focusHeading, LoneLink, Stack } from '@msrp/ui';
import { Loaded, type Loadable } from '@msrp/ui/app';
import {
  ComplaintView,
  FollowedView,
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

/** The shape of every page about complaints. */
const SHAPE = { reading: true, wideButtons: true } as const;

const useSignInPath = () => withReturnPath('/sign-in', returnPathFrom(useLocation()));

/** Any page of the resident, for somebody who is not signed in. */
export function SignInFirstScreen() {
  const { t } = useTranslation();
  const signIn = useSignInPath();
  return (
    <SitePage {...SHAPE} title={t('complaint.mine')}>
      <SignInToSee
        signIn={
          <LoneLink>
            <Link to={signIn}>{t('auth.signIn')}</Link>
          </LoneLink>
        }
      />
    </SitePage>
  );
}

export function MyComplaintsScreen({ value }: { value: Loadable<Paged<OwnComplaintItem>> }) {
  const { t } = useTranslation();
  return (
    <SitePage {...SHAPE} title={t('complaint.mine')}>
      <OwnComplaints
        cards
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
  /** Under the text that says that there is no such complaint. */
  readonly missing?: ReactNode;
  /** Stands in place of that text. */
  readonly instead?: ReactNode;
}
/** The page and its heading stay the same while the complaint loads: they may have the focus. */
function OneComplaint<T>({ value, title, children, missing, instead }: OneComplaintProps<T>) {
  const { t } = useTranslation();
  const notFound = (
    <Stack>
      <p role="alert">{t('complaint.notFound')}</p>
      {missing && <LoneLink>{missing}</LoneLink>}
    </Stack>
  );
  return (
    <SitePage {...SHAPE} title={title}>
      {isMissing(value) ? instead || notFound : <Loaded value={value}>{children}</Loaded>}
    </SitePage>
  );
}

/** To the object on the map. While the city is switched off there is nowhere to lead. */
function objectLinkOf(place: Pick<OwnComplaint, 'cityId' | 'districtId' | 'objectId'>) {
  const { cityId, districtId, objectId } = place;
  if (!districtId || !objectId) return undefined;
  return (name: string) => <Link to={mapPath({ cityId, districtId, objectId })}>{name}</Link>;
}

/** Everything that its author may see. */
export interface MyComplaintScreenProps {
  readonly value: Loadable<OwnComplaint>;
  /** Reopening, before what was reported. */
  readonly reopening?: (complaint: OwnComplaint) => ReactNode;
}
export function MyComplaintScreen({ value, reopening }: MyComplaintScreenProps) {
  const { t } = useTranslation();
  const title =
    value.status === 'ready'
      ? t('complaint.pageNumber', { number: value.data.number })
      : t('complaint.page');
  return (
    <OneComplaint value={value} title={title}>
      {(complaint) => (
        <>
          <LoneLink>
            <Link to="/my-complaints">{t('complaint.mine')}</Link>
          </LoneLink>
          <ComplaintView complaint={complaint} objectLink={objectLinkOf(complaint)}>
            {reopening?.(complaint)}
          </ComplaintView>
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
  /** What a subscriber sees instead of a page that is not public. Null when there is nothing. */
  readonly followed?: Loadable<FollowedComplaint> | null;
  /** The reader is not signed in, and may be a subscriber. */
  readonly isGuest?: boolean;
  readonly onLeave?: () => Promise<unknown>;
}

/** What everybody may see, and joining for residents. */
export function ComplaintScreen(props: ComplaintScreenProps) {
  const { value, subscription, onJoin, followed = null, isGuest, onLeave } = props;
  const { t } = useTranslation();
  const signIn = useSignInPath();
  const content = (complaint: PublicComplaint) => {
    const { id, status } = complaint;
    const isActive = status === 'OPEN' || status === 'IN_PROGRESS';
    return (
      <ComplaintView complaint={complaint} objectLink={objectLinkOf(complaint)}>
        {subscription ? (
          <Loaded value={subscription}>
            {(known) => (
              <Joining
                subscription={known}
                isActive={isActive}
                onChange={async (subscribed) => {
                  const pressed = document.activeElement;
                  await onJoin(subscribed);
                  const heading = document.querySelector<HTMLElement>('main h1');
                  // It cannot be followed again, so the button goes, and the focus with it.
                  const isLost =
                    document.activeElement === pressed || document.activeElement === document.body;
                  if (!subscribed && !isActive && isLost && heading) focusHeading(heading);
                }}
                ownLink={<Link to={`/my-complaints/${id}`}>{t('complaint.own')}</Link>}
              />
            )}
          </Loaded>
        ) : (
          isActive && (
            <LoneLink>
              <Link to={signIn}>{t('complaint.joinGuest')}</Link>
            </LoneLink>
          )
        )}
      </ComplaintView>
    );
  };
  return (
    <OneComplaint
      value={value}
      title={t('complaint.page')}
      // Also for an address that never existed, so it tells nothing about the complaint (DF-16).
      instead={
        followed &&
        !isMissing(followed) && (
          <Loaded value={followed}>
            {(complaint) => (
              <FollowedView complaint={complaint} onLeave={onLeave ?? (() => Promise.resolve())} />
            )}
          </Loaded>
        )
      }
      missing={isGuest && <Link to={signIn}>{t('visibility.guest')}</Link>}
    >
      {content}
    </OneComplaint>
  );
}
