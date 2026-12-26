import { useHeadingFocus } from '@msrp/ui';
import { Outlet, useLocation, type RouteObject } from 'react-router';
import {
  CategoriesRoute,
  CitiesRoute,
  DepartmentsRoute,
  NotFoundRoute,
  RoutesRoute,
  SetupNeededRoute,
  SignInRoute,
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
      { path: '/sign-in', element: <SignInRoute /> },
      { path: '/2fa', element: <VerifyRoute /> },
      { path: '/setup-needed', element: <SetupNeededRoute /> },
      { path: '*', element: <NotFoundRoute /> },
    ],
  },
];
