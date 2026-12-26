import { I18nextProvider, startBrowserI18n } from '@msrp/i18n';
import { useHeadingFocus } from '@msrp/ui';
import '@msrp/ui/tokens.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Outlet, useLocation } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import {
  CategoriesRoute,
  CitiesRoute,
  NotFoundRoute,
  SetupNeededRoute,
  SignInRoute,
  VerifyRoute,
} from './pages.tsx';
import { queryClient } from './session.ts';

const i18n = startBrowserI18n();

function AppShell() {
  useHeadingFocus(useLocation().pathname);
  return <Outlet />;
}

const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: <CitiesRoute /> },
      { path: '/cities/:cityId', element: <CategoriesRoute /> },
      { path: '/sign-in', element: <SignInRoute /> },
      { path: '/2fa', element: <VerifyRoute /> },
      { path: '/setup-needed', element: <SetupNeededRoute /> },
      { path: '*', element: <NotFoundRoute /> },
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
