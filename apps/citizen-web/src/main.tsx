import { createI18n, I18nextProvider, toLocale } from '@msrp/i18n';
import '@msrp/ui/tokens.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { ApiError } from './api.ts';
import { CityPage, DistrictPage, HomePage, NotFoundPage } from './pages.tsx';

const LOCALE_KEY = 'msrp.locale';
const i18n = createI18n(toLocale(localStorage.getItem(LOCALE_KEY)));
const applyLocale = (locale: string) => {
  document.documentElement.lang = locale;
  document.title = i18n.t('app.name');
};
applyLocale(i18n.language);
i18n.on('languageChanged', (locale) => {
  localStorage.setItem(LOCALE_KEY, locale);
  applyLocale(locale);
});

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
  { path: '/', element: <HomePage /> },
  { path: '/cities/:cityId', element: <CityPage /> },
  { path: '/cities/:cityId/districts/:districtId', element: <DistrictPage /> },
  { path: '*', element: <NotFoundPage /> },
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
