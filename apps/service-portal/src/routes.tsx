import { useHeadingFocus } from '@msrp/ui';
import { Outlet, useLocation, type RouteObject } from 'react-router';
import {
  ComplaintPage,
  ComplaintsPage,
  ModerationPage,
  UnroutedPage,
} from './complaints-pages.tsx';
import { HelpArticlePage, HelpPage } from './help-pages.tsx';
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
import { StatisticsPage } from './statistics-page.tsx';
import { WorkProvider } from './work.tsx';

function AppShell() {
  useHeadingFocus(useLocation().pathname);
  return (
    <WorkProvider>
      <Outlet />
    </WorkProvider>
  );
}

export const portalRoutes: RouteObject[] = [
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
      { path: '/statistics', element: <StatisticsPage /> },
      { path: '/help', element: <HelpPage /> },
      { path: '/help/:slug', element: <HelpArticlePage /> },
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
];
