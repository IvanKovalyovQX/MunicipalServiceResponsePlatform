import type { City, District } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { MAP_COLOURS } from '@msrp/map/colours';
import { LinkList, MapLegend } from '@msrp/ui';
import { Link } from 'react-router';
import styles from './map-screen.module.css';

export function CityPanel({ city, districts }: { city: City; districts: readonly District[] }) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const sorted = districts.toSorted((a, b) => a.name[locale].localeCompare(b.name[locale], locale));
  return (
    <>
      <h1>{`${city.name[locale]}: ${t('city.districts').toLocaleLowerCase(locale)}`}</h1>
      <p>{t('city.hint')}</p>
      <LinkList
        label={t('city.heading')}
        items={sorted.map(({ id, name }) => ({
          id,
          link: <Link to={`/cities/${city.id}/districts/${id}`}>{name[locale]}</Link>,
        }))}
      />
    </>
  );
}

export function DistrictPanel({ district }: { district: District }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Link className={styles.back} to={`/cities/${district.cityId}`}>
        {t('district.back')}
      </Link>
      <h1>{district.name[toLocale(i18n.language)]}</h1>
      <MapLegend
        label={t('district.legend')}
        items={[
          { colour: MAP_COLOURS.building, text: t('objects.building') },
          { colour: MAP_COLOURS.street, text: t('objects.street') },
          { colour: MAP_COLOURS.area, text: t('objects.area') },
        ]}
      />
    </>
  );
}
