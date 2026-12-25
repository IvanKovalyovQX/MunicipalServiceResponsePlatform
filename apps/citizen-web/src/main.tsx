import { I18nextProvider, startBrowserI18n } from '@msrp/i18n';
import { watchLinkToken } from '@msrp/ui/app';
import '@msrp/ui/tokens.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import {
  AccountPage,
  CheckEmailPage,
  ConfirmEmailPage,
  ForgotPasswordPage,
  RegisterPage,
  ResetPasswordPage,
  SignInPage,
} from './account-pages.tsx';
import { ApiError } from './api.ts';
import { AppShell } from './app-shell.tsx';
import { MapPage } from './map-page.tsx';
import { ComplaintPage, MyComplaintPage, MyComplaintsPage } from './complaint-pages.tsx';
import { HomePage, NotFoundPage } from './pages.tsx';

const i18n = startBrowserI18n();
watchLinkToken();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
    },
  },
});

const router = createBrowserRouter([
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
]);

const root = document.getElementById('root');
if (!root) throw new Error('No #root element');
createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  </StrictMode>,
);
