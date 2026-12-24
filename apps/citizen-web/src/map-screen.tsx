import { toLocale, useTranslation } from '@msrp/i18n';
import { AppHeader, LanguageSwitch } from '@msrp/ui';
import type { ReactNode } from 'react';
import styles from './map-screen.module.css';

/** Page layout: the map, and a panel with the same information for people who do not use it. */
export function MapScreen({ map, children }: { map: ReactNode; children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={styles.screen}>
      <AppHeader name={t('app.name')}>
        <LanguageSwitch
          label={t('app.language')}
          value={toLocale(i18n.language)}
          onChange={(language) => void i18n.changeLanguage(language)}
        />
      </AppHeader>
      <main className={styles.body}>
        <div className={styles.map}>{map}</div>
        <div className={styles.panel}>{children}</div>
      </main>
    </div>
  );
}
