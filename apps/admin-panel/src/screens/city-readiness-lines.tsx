import { useTranslation } from '@msrp/i18n';
import { useEffect, useState } from 'react';
import { readReadiness, type Readiness, type ReadinessApi } from '../city-readiness.ts';
import styles from '../panel.module.css';

export interface CityReadinessLinesProps {
  readonly cityId: string;
  readonly api: ReadinessApi;
}

/** ADM-01: what is not ready in a city that is about to be opened. Read again each time. */
export function CityReadinessLines({ cityId, api }: CityReadinessLinesProps) {
  const { t } = useTranslation();
  const [found, setFound] = useState<Readiness>();
  useEffect(() => {
    const closing = new AbortController();
    void readReadiness(api, cityId, closing.signal).then((result) => {
      if (!closing.signal.aborted) setFound(result);
    });
    return () => closing.abort();
  }, [api, cityId]);

  const linesOf = (readiness: Readiness): string[] => {
    if (readiness.kind === 'unknown') return [t('admin.newCity.ready.unknown')];
    if (readiness.kind === 'noCategory') return [t('admin.newCity.ready.noCategory')];
    const { missingRoutes, units, categories } = readiness;
    return [
      t('admin.routes.missingCount', { number: missingRoutes }),
      units ? t('admin.newCity.ready.units', { ...units }) : t('admin.newCity.ready.unitsUnknown'),
      t('admin.newCity.ready.categories', { ...categories }),
    ];
  };
  return (
    <>
      <h3>{t('admin.newCity.ready.heading')}</h3>
      {/* There from the start, so that a screen reader announces what comes. */}
      <div role="status" aria-atomic="true" className={styles.readiness}>
        {(found ? linesOf(found) : [t('admin.newCity.ready.checking')]).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </>
  );
}
