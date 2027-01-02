import { useTranslation } from '@msrp/i18n';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useEffect, type ComponentType, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { AdminApi } from './api.ts';
import { BoundaryPage } from './boundary-page.tsx';
import { CategoriesPage } from './categories.tsx';
import { CitiesPage } from './cities.tsx';
import { useCities } from './city-lists.ts';
import type { CityPageProps } from './city-page.tsx';
import { DepartmentsPage } from './departments.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { toPanelPath, toPortal } from './paths.ts';
import { ReasonsPage } from './reasons.tsx';
import { RoutingPage } from './routing.tsx';
import {
  NoAccessScreen,
  SetupNeededScreen,
  SignInScreen,
  VerifyScreen,
} from './screens/sign-in-screens.tsx';
import {
  api,
  enterPassword,
  markSignedIn,
  returnPathOf,
  saveLocale,
  stepPath,
  toNotice,
  useEnterPanel,
  useSignOut,
  useStaffMe,
  wasSignedIn,
} from './session.ts';
import { SessionWarning } from './session-warning.tsx';
import { SettingsPage } from './settings.tsx';
import { ThresholdsPage } from './thresholds.tsx';
import { useUnsaved } from './use-unsaved.ts';

/** For a platform admin. Everybody else who is signed in learns that this is not for them. */
export function Protected({ children }: { children: (person: PersonActions) => ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const person: PersonActions = {
    ...{ onLanguage: saveLocale, onSignOut: useSignOut(), unsaved: useUnsaved() },
  };
  const me = useStaffMe();
  const isSignedIn = !!me.data;
  useEffect(() => {
    if (isSignedIn) markSignedIn();
  }, [isSignedIn]);
  if (me.data === null || (me.error instanceof ApiError && me.error.status === 401)) {
    const notice = wasSignedIn() ? 'expired' : undefined;
    return <Navigate replace to={stepPath('/sign-in', toPanelPath(pathname), notice)} />;
  }
  if (!me.data) {
    return (
      <PanelPage title={t('admin.name')}>
        <Loaded value={toLoadable(me)}>{() => null}</Loaded>
      </PanelPage>
    );
  }
  return (
    <>
      {me.data.role === 'PLATFORM_ADMIN' ? (
        children(person)
      ) : (
        <NoAccessScreen person={person} portalUrl={toPortal()} />
      )}
      <SessionWarning />
    </>
  );
}

export const CitiesRoute = () => (
  <Protected>{(person) => <CitiesPage person={person} api={api} />}</Protected>
);

function WithMap({ person }: { person: PersonActions }) {
  const { cityId = '' } = useParams();
  return <MapUpdatePage key={cityId} person={person} cityId={cityId} api={api} />;
}
/** Open for a disabled city too, unlike the pages of a city. */
export const MapUpdateRoute = () => (
  <Protected>{(person) => <WithMap person={person} />}</Protected>
);

function WithBoundaries({ person }: { person: PersonActions }) {
  const { cityId = '' } = useParams();
  return <BoundaryPage key={cityId} person={person} cityId={cityId} api={api} />;
}
/** Open for every city with a map, as the page above. */
export const BoundariesRoute = () => (
  <Protected>{(person) => <WithBoundaries person={person} />}</Protected>
);

type AnyCityPage = ComponentType<CityPageProps & { readonly api: AdminApi }>;

/** Only an admin may read every city, so this is asked after it is known who is there. */
function WithCity({ page: Page, person }: { page: AnyCityPage; person: PersonActions }) {
  const { cityId = '' } = useParams();
  return <Page key={cityId} person={person} cityId={cityId} cities={useCities()} api={api} />;
}
const routeOf = (page: AnyCityPage) =>
  function CityRoute() {
    return <Protected>{(person) => <WithCity page={page} person={person} />}</Protected>;
  };

export const CategoriesRoute = routeOf(CategoriesPage);
export const DepartmentsRoute = routeOf(DepartmentsPage);
export const RoutesRoute = routeOf(RoutingPage);
export const SettingsRoute = routeOf(SettingsPage);
export const ReasonsRoute = routeOf(ReasonsPage);
export const ThresholdsRoute = routeOf(ThresholdsPage);

export function SignInRoute() {
  const [params] = useSearchParams();
  const returnTo = returnPathOf(useLocation().search);
  const navigate = useNavigate();
  return (
    <SignInScreen
      notice={toNotice(params.get('notice'))}
      hasUnsaved={useUnsaved().length > 0}
      forgotUrl={toPortal('/forgot-password')}
      onSubmit={async (credentials) => {
        await navigate(await enterPassword(credentials, returnTo));
      }}
    />
  );
}

export function VerifyRoute() {
  const returnTo = returnPathOf(useLocation().search);
  const navigate = useNavigate();
  const enter = useEnterPanel(returnTo);
  return (
    <VerifyScreen
      hasUnsaved={useUnsaved().length > 0}
      onSubmit={async (factor) => {
        try {
          await enter(await api.verifyTwoFactor(factor));
        } catch (error) {
          // The time for the second step is over, so it starts again from the password.
          if (!(error instanceof ApiError && error.code === 'TOKEN_INVALID')) throw error;
          await navigate(stepPath('/sign-in', returnTo, 'step-expired'), { replace: true });
        }
      }}
    />
  );
}

export const SetupNeededRoute = () => <SetupNeededScreen portalUrl={toPortal()} />;

export function NotFoundRoute() {
  const { t } = useTranslation();
  return (
    <PanelPage title={t('portal.notFound')}>
      <p>{t('state.notFound')}</p>
    </PanelPage>
  );
}
