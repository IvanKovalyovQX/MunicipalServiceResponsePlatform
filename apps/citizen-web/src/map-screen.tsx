import { useTranslation } from '@msrp/i18n';
import { revealFocus, useDocumentTitle } from '@msrp/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import styles from './map-screen.module.css';
import { SiteHeader } from './site-header.tsx';

/** On a computer the panel lies on the map: 16 px from the edge and 392 px wide. */
export const coveredLeft = () => (matchMedia('(min-width: 768px)').matches ? 16 + 392 : 0);

export interface MapScreenProps {
  readonly map: ReactNode;
  /** What the map shows: a city, a district or an object. */
  readonly title?: string;
  /** Differs for every choice of an object or street. On a phone the page then scrolls to the map. */
  readonly choice?: string | null;
  readonly children?: ReactNode;
}

/** Page layout: the map, and a panel with the same information for people who do not use it. */
export function MapScreen({ map, title, choice, children }: MapScreenProps) {
  const { t } = useTranslation();
  useDocumentTitle(title ? `${title} – ${t('app.name')}` : t('app.name'));
  const mapArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!choice) return;
    mapArea.current?.scrollIntoView({ block: 'nearest' });
    revealFocus();
  }, [choice]);
  useEffect(() => {
    // Otherwise Back would return to the place in the list, away from the map.
    history.scrollRestoration = 'manual';
    return () => {
      history.scrollRestoration = 'auto';
    };
  }, []);
  return (
    <div className={styles.screen}>
      <SiteHeader />
      <main className={styles.body}>
        <div ref={mapArea} className={styles.map}>
          {map}
        </div>
        <div className={styles.panel} data-testid="map-panel">
          {children}
        </div>
      </main>
    </div>
  );
}
