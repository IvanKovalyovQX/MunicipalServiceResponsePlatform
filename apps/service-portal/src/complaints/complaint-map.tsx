import { useTranslation } from '@msrp/i18n';
import type { DistrictMapProps } from '@msrp/map';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ComponentType } from 'react';
import styles from './complaints.module.css';
import { keys, type ComplaintsPort } from './port.ts';

/** The map code is large, so it is loaded only when a card is open. */
export const LazyMap = lazy(async (): Promise<{ default: ComponentType<DistrictMapProps> }> => {
  try {
    return { default: (await import('@msrp/map')).DistrictMap };
  } catch {
    return { default: NoMap };
  }
});
function NoMap() {
  return <p className={styles.note}>{useTranslation().t('queue.card.noMap')}</p>;
}

export interface ComplaintMapProps {
  readonly port: ComplaintsPort;
  readonly objectId: string;
  /** Replaced in stories, which have no map files. */
  readonly map: ComponentType<DistrictMapProps>;
}

/** The object of the complaint on the map of its district. The address is written on the card. */
export function ComplaintMap({ port, objectId, map: DistrictMap }: ComplaintMapProps) {
  const { t } = useTranslation();
  const [hasFailed, setFailed] = useState(false);
  const found = useQuery({
    queryKey: [...keys.object(objectId), 'with district'],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const object = await port.getObject(objectId, signal).catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      });
      if (object?.status !== 'ACTIVE') return null;
      const districts = await port.listDistricts(object.cityId, signal);
      return { object, district: districts.find(({ id }) => id === object.districtId) };
    },
  });
  if (found.data === null) return <p className={styles.note}>{t('queue.card.objectGone')}</p>;
  if (hasFailed || (!found.data && found.isError) || (found.data && !found.data.district)) {
    return <NoMap />;
  }
  if (!found.data?.district) return <p className={styles.note}>{t('state.loading')}</p>;
  const { object, district } = found.data;
  return (
    <Suspense fallback={<p className={styles.note}>{t('state.loading')}</p>}>
      <div className={styles.map}>
        <DistrictMap
          tilesUrl={district.tilesUrl}
          bbox={district.bbox}
          labels={{
            map: t('district.map'),
            zoomIn: t('map.zoomIn'),
            zoomOut: t('map.zoomOut'),
          }}
          objectId={object.id}
          sectionIds={null}
          view={object.bbox}
          onObjectSelect={() => undefined}
          onError={() => setFailed(true)}
        />
      </div>
    </Suspense>
  );
}
