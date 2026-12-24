import { useTranslation } from '@msrp/i18n';
import { useDocumentTitle } from '@msrp/ui';
import type { ReactNode } from 'react';
import styles from './map-screen.module.css';
import { SiteHeader } from './site-header.tsx';

/** Page layout: the map, and a panel with the same information for people who do not use it. */
export function MapScreen({ map, children }: { map: ReactNode; children?: ReactNode }) {
  const { t } = useTranslation();
  useDocumentTitle(t('app.name'));
  return (
    <div className={styles.screen}>
      <SiteHeader />
      <main className={styles.body}>
        <div className={styles.map}>{map}</div>
        <div className={styles.panel}>{children}</div>
      </main>
    </div>
  );
}
