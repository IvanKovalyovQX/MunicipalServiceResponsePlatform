import type { City } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { LinkList, LoneLink } from '@msrp/ui';
import { Loaded, type Loadable } from '@msrp/ui/app';
import type { HelpSlug } from '@msrp/ui/help';
import { ApiError } from '@msrp/ui/http';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { PanelPage, type PersonActions } from './panel-page.tsx';

export const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

export interface ShownCity {
  readonly cityId: string;
  /** In the language of the page. */
  readonly cityName: string;
}
export interface CityPageProps {
  readonly person: PersonActions;
  /** From the address. */
  readonly cityId: string;
  readonly cities: Loadable<readonly City[]>;
}

/** A page about one published city, once it is known that there is such a city. */
export function CityPage(
  props: CityPageProps & {
    /** The article about the page. */
    help: HelpSlug;
    children: (city: ShownCity) => ReactNode;
  },
) {
  const { person, cityId, cities, help, children } = props;
  const { t, i18n } = useTranslation();
  if (cities.status !== 'ready') {
    return (
      <PanelPage title={t('admin.name')} person={person} help={help}>
        <Loaded value={cities}>{() => null}</Loaded>
      </PanelPage>
    );
  }
  const city = cities.data.find(({ id }) => id === cityId.toLowerCase());
  if (!city) return <UnknownCity person={person} />;
  return children({ cityId: city.id, cityName: city.name[toLocale(i18n.language)] });
}

export function UnknownCity({ person }: { person: PersonActions }) {
  const { t } = useTranslation();
  return (
    <PanelPage title={t('admin.unknownCity')} person={person}>
      <AllCities />
    </PanelPage>
  );
}

function AllCities() {
  const { t } = useTranslation();
  return (
    <LoneLink>
      <Link to="/">{t('admin.allCities')}</Link>
    </LoneLink>
  );
}

/** The way back, and what can be managed in this city. */
export function CityLinks({ cityId, cityName }: ShownCity) {
  const { t } = useTranslation();
  const page = `/cities/${cityId}`;
  const links = [
    { id: 'categories', to: page, text: t('admin.departments.categoriesLink') },
    { id: 'departments', to: `${page}/departments`, text: t('admin.departments.link') },
    { id: 'routes', to: `${page}/routes`, text: t('admin.routes.link') },
    { id: 'settings', to: `${page}/settings`, text: t('admin.settings.link') },
    { id: 'reasons', to: `${page}/rejection-reasons`, text: t('admin.reasons.link') },
    { id: 'thresholds', to: `${page}/overdue-thresholds`, text: t('admin.thresholds.link') },
  ];
  return (
    <>
      <AllCities />
      <LinkList
        tabs
        label={cityName}
        items={links.map(({ id, to, text }) => ({
          id,
          link: (
            <NavLink to={to} end>
              {text}
            </NavLink>
          ),
        }))}
      />
    </>
  );
}
