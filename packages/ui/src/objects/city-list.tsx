import type { City } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { LinkList } from '../link-list.tsx';
import styles from './objects.module.css';

export interface CityListProps {
  readonly cities: readonly City[];
  readonly currentId: string;
  /** Marks the link of the current city with `aria-current`. */
  readonly link: (city: City, name: string, isCurrent: boolean) => ReactNode;
}

/** A choice between cities. With one city there is nothing to choose. */
export function CityList({ cities, currentId, link }: CityListProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  if (cities.length < 2) return null;
  const sorted = cities.toSorted((a, b) => a.name[locale].localeCompare(b.name[locale], locale));
  return (
    <section className={styles.block}>
      <h2>{t('cities')}</h2>
      <LinkList
        label={t('cities')}
        items={sorted.map((city) => ({
          id: city.id,
          link: link(city, city.name[locale], city.id === currentId),
        }))}
      />
    </section>
  );
}
