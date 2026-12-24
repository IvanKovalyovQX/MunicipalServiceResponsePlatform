import type { GeoObject } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { buttonClass, revealFocus } from '@msrp/ui';
import type { Loadable } from '@msrp/ui/app';
import { ObjectWindow } from '@msrp/ui/objects';
import { useEffect, useRef, type RefObject } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useNearby } from './map-data.tsx';
import {
  correctedPath,
  mapPath,
  objectPath,
  windowOrigin,
  type MapLocation,
} from './map-location.ts';
import { returnPathFrom, withReturnPath } from './return-path.ts';
import { useSession } from './session.tsx';

export interface ObjectDialogProps {
  readonly place: MapLocation;
  readonly object: Loadable<GeoObject>;
  readonly searchField: RefObject<HTMLInputElement | null>;
}

/** The window of the object in the address. Closing it removes the object from the address. */
export function ObjectDialog({ place, object, searchField }: ObjectDialogProps) {
  const { t } = useTranslation();
  const { me } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const data = object.status === 'ready' ? object.data : null;
  const nearby = useNearby(data?.status === 'ACTIVE' ? data.id : null);

  const corrected = data && correctedPath(place, data);
  useEffect(() => {
    if (corrected) void navigate(corrected, { replace: true });
  }, [corrected, navigate]);

  useEffect(
    () => () => {
      // The browser has returned the focus, unless what had it is gone or there was nothing.
      if (document.activeElement === document.body) {
        searchField.current?.focus({ preventScroll: true });
      }
      revealFocus();
    },
    [searchField],
  );

  const { closesWithBack } = windowOrigin(location.state);
  const closing = useRef<string>(undefined);
  const close = () => {
    // Going back takes a moment. A second Escape meanwhile must not go back twice.
    if (closing.current === location.key) return;
    closing.current = location.key;
    if (closesWithBack) void navigate(-1);
    else void navigate(mapPath({ ...place, objectId: null }), { replace: true });
  };

  return (
    <ObjectWindow
      object={object}
      nearby={nearby}
      nearbyLink={(other, content) => (
        // Replaces the entry, so that Back closes the window instead of retracing every step.
        <Link
          replace
          to={objectPath(place, other)}
          state={{ closesWithBack: closesWithBack && other.districtId === place.districtId }}
        >
          {content}
        </Link>
      )}
      signIn={
        !me && (
          <Link
            className={buttonClass('secondary')}
            to={withReturnPath('/sign-in', returnPathFrom(location))}
          >
            {t('auth.signIn')}
          </Link>
        )
      }
      onClose={close}
    />
  );
}
