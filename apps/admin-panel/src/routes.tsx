import { useHeadingFocus } from '@msrp/ui';
import { Outlet, useLocation, type RouteObject } from 'react-router';
import { HelpArticleRoute, HelpRoute } from './help-pages.tsx';
import {
  BoundariesRoute,
  CategoriesRoute,
  CitiesRoute,
  DepartmentsRoute,
  MapUpdateRoute,
  NotFoundRoute,
  ReasonsRoute,
  RoutesRoute,
  SettingsRoute,
  SetupNeededRoute,
  SignInRoute,
  ThresholdsRoute,
  VerifyRoute,
} from './pages.tsx';

function AppShell() {
  useHeadingFocus(useLocation().pathname);
  return <Outlet />;
}

export const panelRoutes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <CitiesRoute /> },
      { path: '/cities/:cityId', element: <CategoriesRoute /> },
      { path: '/cities/:cityId/departments', element: <DepartmentsRoute /> },
      { path: '/cities/:cityId/routes', element: <RoutesRoute /> },
      { path: '/cities/:cityId/settings', element: <SettingsRoute /> },
      { path: '/cities/:cityId/rejection-reasons', element: <ReasonsRoute /> },
      { path: '/cities/:cityId/overdue-thresholds', element: <ThresholdsRoute /> },
      { path: '/cities/:cityId/map-update', element: <MapUpdateRoute /> },
      { path: '/cities/:cityId/district-boundaries', element: <BoundariesRoute /> },
      { path: '/help', element: <HelpRoute /> },
      { path: '/help/:slug', element: <HelpArticleRoute /> },
      { path: '/sign-in', element: <SignInRoute /> },
      { path: '/2fa', element: <VerifyRoute /> },
      { path: '/setup-needed', element: <SetupNeededRoute /> },
      { path: '*', element: <NotFoundRoute /> },
    ],
  },
];
