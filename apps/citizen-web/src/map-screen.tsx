import { useTranslation } from '@msrp/i18n';
import { revealFocus, useDocumentTitle } from '@msrp/ui';
import { useEffect, useRef, type ReactNode } from 'react';
import styles from './map-screen.module.css';
import { SiteHeader } from './site-header.tsx';

/** On a computer the panel lies on the map: 16 px from the edge and 392 px wide. */
export const coveredLeft = () => (matchMedia('(min-width: 768px)').matches ? 16 + 392 : 0);

/**
 * Height of the strip of the map above the window of an object on a phone. The map then starts at
 * the top of the screen. Without a limit where the window stands beside the map, or fills the screen.
 */
export function uncoveredHeight(): number {
  if (matchMedia('(min-width: 768px)').matches) return Infinity;
  // The same height as `.strip` in `form.module.css` of `packages/ui`.
  const strip = innerHeight - Math.max(innerHeight * 0.65, 400);
  return strip > 0 ? strip : Infinity;
}

export interface MapScreenProps {
  readonly map: ReactNode;
  /** What the map shows: a city, a district or an object. */
  readonly title?: string;
  /** Differs for every choice of an object or street. On a phone the page then scrolls to the map. */
  readonly choice?: string | null;
  /** The window of an object is open. On a phone the map then starts at the top of the screen. */
  readonly hasWindow?: boolean;
  readonly children?: ReactNode;
}

/** Page layout: the map, and a panel with the same information for people who do not use it. */
export function MapScreen(props: MapScreenProps) {
  const { map, title, choice, hasWindow = false, children } = props;
  const { t } = useTranslation();
  useDocumentTitle(title ? `${title} – ${t('app.name')}` : t('app.name'));
  const mapArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!choice) return;
    mapArea.current?.scrollIntoView({ block: 'nearest' });
    revealFocus();
  }, [choice]);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasWindow || !page.current) return;
    const align = () => {
      if (matchMedia('(min-width: 768px)').matches) return;
      scrollBy({ top: mapArea.current?.getBoundingClientRect().top, behavior: 'instant' });
    };
    // Also when the header or the panel gets another height: their content may still be loading.
    const parts = new ResizeObserver(align);
    for (const part of page.current.children) parts.observe(part);
    return () => parts.disconnect();
  }, [hasWindow, choice]);
  useEffect(() => {
    // Otherwise Back would return to the place in the list, away from the map.
    history.scrollRestoration = 'manual';
    return () => {
      history.scrollRestoration = 'auto';
    };
  }, []);
  return (
    <div ref={page} className={styles.screen}>
      <SiteHeader />
      <main className={`${styles.body} ${hasWindow ? styles.withWindow : ''}`}>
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
