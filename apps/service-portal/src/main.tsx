import { I18nextProvider, startBrowserI18n } from '@msrp/i18n';
import { useHeadingFocus } from '@msrp/ui';
import { watchLinkToken } from '@msrp/ui/app';
import '@msrp/ui/tokens.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Outlet, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import {
  ComplaintPage,
  ComplaintsPage,
  ModerationPage,
  UnroutedPage,
} from './complaints-pages.tsx';
import { queryClient } from './session.ts';
import {
  ForgotPasswordPage,
  RecoveryCodesPage,
  RequestAccessPage,
  SetPasswordPage,
  SetupPage,
  SignInPage,
  VerifyPage,
} from './sign-in-pages.tsx';
import { HomePage, NotFoundPage, RequestsPage, StaffPage } from './staff-pages.tsx';
import { WorkProvider } from './work.tsx';

const i18n = startBrowserI18n();
watchLinkToken();

function AppShell() {
  useHeadingFocus(useLocation().pathname);
  return (
    <WorkProvider>
      <Outlet />
    </WorkProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/complaints', element: <ComplaintsPage /> },
      { path: '/complaints/unrouted', element: <UnroutedPage /> },
      { path: '/complaints/:id', element: <ComplaintPage /> },
      { path: '/moderation', element: <ModerationPage /> },
      { path: '/requests', element: <RequestsPage /> },
      { path: '/staff', element: <StaffPage /> },
      { path: '/request-access', element: <RequestAccessPage /> },
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/2fa', element: <VerifyPage /> },
      { path: '/2fa/setup', element: <SetupPage /> },
      { path: '/recovery-codes', element: <RecoveryCodesPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/set-password', element: <SetPasswordPage /> },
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
