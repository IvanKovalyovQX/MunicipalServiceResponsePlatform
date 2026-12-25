import type { GeoObject } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { buttonClass } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import {
  ComplaintHistory,
  MediaGallery,
  ObjectComplaints,
  OwnComplaints,
  SignInToSee,
} from '@msrp/ui/complaints';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { keys, usePaged, WITH_LINKS } from './complaint-data.ts';
import { mapPath, type MapLocation } from './map-location.ts';
import { returnPathFrom, withReturnPath } from './return-path.ts';
import { api, useSession } from './session.tsx';

/** The part of the window of an object that is about complaints. */
export function ComplaintsOfObject({ place, object }: { place: MapLocation; object: GeoObject }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const form = mapPath({ ...place, objectId: object.id, isReport: true });
  return (
    <ObjectComplaints
      submitLink={
        object.status === 'ACTIVE' && (
          <Link className={buttonClass()} to={me ? form : withReturnPath('/sign-in', form)}>
            {t('complaint.submit')}
          </Link>
        )
      }
      history={<History objectId={object.id} />}
      mine={<Mine objectId={object.id} />}
    />
  );
}

function History({ objectId }: { objectId: string }) {
  const history = usePaged({
    queryKey: keys.history(objectId),
    read: (cursor, signal) => api.objectHistory(objectId, cursor, signal),
  });
  return (
    <ComplaintHistory
      value={history}
      link={({ id }, content) => <Link to={`/complaints/${id}`}>{content}</Link>}
      evidence={({ id }) => <Evidence id={id} />}
    />
  );
}

function Evidence({ id }: { id: string }) {
  const { t } = useTranslation();
  const page = useQuery({
    ...WITH_LINKS,
    queryKey: keys.page(id),
    queryFn: ({ signal }) => api.getComplaint(id, signal),
  });
  return (
    <Loaded value={toLoadable(page)}>
      {({ evidence, filesUnavailable }) =>
        filesUnavailable ? (
          <p role="status">{t('complaint.filesUnavailable')}</p>
        ) : (
          <MediaGallery label={t('complaint.evidence')} files={evidence} />
        )
      }
    </Loaded>
  );
}

function Mine({ objectId }: { objectId: string }) {
  const { t } = useTranslation();
  const { me } = useSession();
  const location = useLocation();
  const own = usePaged({
    queryKey: keys.own(me?.id ?? '', objectId),
    enabled: me !== null,
    read: (cursor, signal) => api.ownComplaints(objectId, cursor, signal),
  });
  if (!me) {
    const to = withReturnPath('/sign-in', returnPathFrom(location));
    return <SignInToSee signIn={<Link to={to}>{t('auth.signIn')}</Link>} />;
  }
  return (
    <OwnComplaints
      value={own}
      empty={t('complaint.mineEmptyObject')}
      link={({ id }, content) => <Link to={`/my-complaints/${id}`}>{content}</Link>}
    />
  );
}
