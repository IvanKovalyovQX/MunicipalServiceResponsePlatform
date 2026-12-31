import { useTranslation } from '@msrp/i18n';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { CategoriesPage } from './categories.tsx';
import { DepartmentsPage } from './departments.tsx';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { toPanelPath, toPortal } from './paths.ts';
import { ReasonsPage } from './reasons.tsx';
import { RoutingPage } from './routing.tsx';
import { CitiesScreen } from './screens/cities-screen.tsx';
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

/** For a platform admin. Everybody else who is signed in learns that this is not for them. */
export function Protected({ children }: { children: (person: PersonActions) => ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const person: PersonActions = { onLanguage: saveLocale, onSignOut: useSignOut() };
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

const useCities = () =>
  useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.listCities(signal) });

export function CitiesRoute() {
  const cities = toLoadable(useCities());
  return <Protected>{(person) => <CitiesScreen person={person} cities={cities} />}</Protected>;
}

export function CategoriesRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <CategoriesPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function DepartmentsRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <DepartmentsPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function RoutesRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <RoutingPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function SettingsRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <SettingsPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function ReasonsRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <ReasonsPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function ThresholdsRoute() {
  const { cityId = '' } = useParams();
  const cities = toLoadable(useCities());
  return (
    <Protected>
      {(person) => (
        <ThresholdsPage key={cityId} person={person} cityId={cityId} cities={cities} api={api} />
      )}
    </Protected>
  );
}

export function SignInRoute() {
  const [params] = useSearchParams();
  const returnTo = returnPathOf(useLocation().search);
  const navigate = useNavigate();
  return (
    <SignInScreen
      notice={toNotice(params.get('notice'))}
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
