import type { RouteObject } from 'react-router';
import {
  AccountPage,
  CheckEmailPage,
  ConfirmEmailPage,
  ForgotPasswordPage,
  RegisterPage,
  ResetPasswordPage,
  SignInPage,
} from './account-pages.tsx';
import { AppShell } from './app-shell.tsx';
import { ComplaintPage, MyComplaintPage, MyComplaintsPage } from './complaint-pages.tsx';
import { MapPage } from './map-page.tsx';
import { HomePage, NotFoundPage } from './pages.tsx';

/** Every address of the application. */
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <HomePage /> },
      {
        // One element for both addresses, so that the search stays while the map changes.
        path: '/cities/:cityId',
        element: <MapPage />,
        children: [
          { index: true, element: null },
          { path: 'districts/:districtId', element: null },
        ],
      },
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/check-email', element: <CheckEmailPage /> },
      { path: '/confirm-email', element: <ConfirmEmailPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/account', element: <AccountPage /> },
      { path: '/my-complaints', element: <MyComplaintsPage /> },
      { path: '/my-complaints/:id', element: <MyComplaintPage /> },
      { path: '/complaints/:id', element: <ComplaintPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
