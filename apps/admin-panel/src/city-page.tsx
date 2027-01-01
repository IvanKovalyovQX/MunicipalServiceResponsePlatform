import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, LinkList, LoneLink } from '@msrp/ui';
import { Loaded, type Loadable } from '@msrp/ui/app';
import type { HelpSlug } from '@msrp/ui/help';
import { ApiError } from '@msrp/ui/http';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { isPrepared, useReadAgain, type PanelCity } from './city-lists.ts';
import { goToHeading } from './go-to-heading.ts';
import { PanelPage, type PersonActions } from './panel-page.tsx';

export const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

export interface ShownCity {
  readonly cityId: string;
  /** In the language of the page. */
  readonly cityName: string;
  /** It has its map, and residents do not see it until it is opened. */
  readonly isNotOpen: boolean;
}
export interface CityPageProps {
  readonly person: PersonActions;
  /** From the address. */
  readonly cityId: string;
  readonly cities: Loadable<readonly PanelCity[]>;
}

/** A page about one city that is open or has its first map, once it is known that there is one. */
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
  const cityName = city.name[toLocale(i18n.language)];
  if (isPrepared(city)) return children({ cityId: city.id, cityName, isNotOpen: true });
  if (!city.enabled) {
    return <ClosedCity person={person} cityName={cityName} isNew={city.awaitsOpening === true} />;
  }
  if (!city.isPublic) return <CityNotReady person={person} cityName={cityName} />;
  return children({ cityId: city.id, cityName, isNotOpen: false });
}

export function UnknownCity({ person }: { person: PersonActions }) {
  const { t } = useTranslation();
  return (
    <MissingCity title={t('admin.unknownCity')} person={person}>
      <AllCities />
    </MissingCity>
  );
}

interface MissingCityProps {
  readonly person: PersonActions;
  readonly cityName: string;
}

/** D-10: its pages open when it gets its first map, or when it is enabled again. */
function ClosedCity({ person, cityName, isNew }: MissingCityProps & { isNew: boolean }) {
  const { t } = useTranslation();
  const texts = isNew ? 'admin.newCity' : 'admin.cityEdit';
  return (
    <MissingCity title={t(`${texts}.closedTitle`, { city: cityName })} person={person}>
      <p>{t(`${texts}.closedText`)}</p>
      <AllCities />
    </MissingCity>
  );
}

/** D-10: an enabled city that residents do not see yet, or that the catalog does not know yet. */
export function CityNotReady(
  props: MissingCityProps & {
    /** The catalog does not know it, so it may have been disabled after the lists were read. */
    isRefused?: boolean;
    /** Everything has been read again. */
    onAgain?: () => void;
  },
) {
  const { person, cityName, isRefused = false, onAgain } = props;
  const { t } = useTranslation();
  const readAgain = useReadAgain();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (isRefused) void readAgain('lists');
    // Once for each refusal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tryAgain = async () => {
    setPending(true);
    await readAgain('page');
    setPending(false);
    onAgain?.();
  };
  return (
    <MissingCity title={t('admin.cityEdit.notReadyTitle', { city: cityName })} person={person}>
      <p>{t('admin.cityEdit.notReadyText')}</p>
      <Actions>
        <Button pending={pending} onClick={() => void tryAgain()}>
          {t('state.retry')}
        </Button>
      </Actions>
      <AllCities />
    </MissingCity>
  );
}

/** Instead of a page of a city. What had the focus there, or here, may be gone. */
function MissingCity(props: { title: string; person: PersonActions; children: ReactNode }) {
  useEffect(() => {
    const keepFocus = () => {
      // As after a navigation: the focus follows a person, not a page that opens by itself.
      if (navigator.userActivation.hasBeenActive && document.activeElement === document.body) {
        goToHeading();
      }
    };
    keepFocus();
    return keepFocus;
  }, []);
  return <PanelPage {...props} />;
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
export function CityLinks({ cityId, cityName, isNotOpen }: ShownCity) {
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
      {isNotOpen && <p>{t('admin.newCity.pageNotice')}</p>}
    </>
  );
}
