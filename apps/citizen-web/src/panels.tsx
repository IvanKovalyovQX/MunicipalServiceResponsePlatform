import type { City, District } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { MAP_COLOURS } from '@msrp/map/colours';
import { LinkList, MapLegend } from '@msrp/ui';
import { CityList } from '@msrp/ui/objects';
import { Link } from 'react-router';
import styles from './map-screen.module.css';

export function CityPanel({ city }: { city: City }) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return <h1>{`${city.name[locale]}: ${t('city.districts').toLocaleLowerCase(locale)}`}</h1>;
}
export const CityHint = () => <p>{useTranslation().t('city.hint')}</p>;

interface DistrictLinksProps {
  readonly city: City;
  readonly districts: readonly District[];
}
export function DistrictLinks({ city, districts }: DistrictLinksProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const sorted = districts.toSorted((a, b) => a.name[locale].localeCompare(b.name[locale], locale));
  return (
    <LinkList
      label={t('city.heading')}
      items={sorted.map(({ id, name }) => ({
        id,
        link: <Link to={`/cities/${city.id}/districts/${id}`}>{name[locale]}</Link>,
      }))}
    />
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
    </>
  );
}

export function DistrictLegend() {
  const { t } = useTranslation();
  return (
    <MapLegend
      label={t('district.legend')}
      items={[
        { colour: MAP_COLOURS.building, text: t('objects.building') },
        { colour: MAP_COLOURS.street, text: t('objects.street') },
        { colour: MAP_COLOURS.area, text: t('objects.area') },
      ]}
    />
  );
}

export function Cities({ cities, currentId }: { cities: readonly City[]; currentId: string }) {
  return (
    <CityList
      cities={cities}
      currentId={currentId}
      link={({ id }, name, isCurrent) => (
        <Link to={`/cities/${id}`} aria-current={isCurrent || undefined}>
          {name}
        </Link>
      )}
    />
  );
}
