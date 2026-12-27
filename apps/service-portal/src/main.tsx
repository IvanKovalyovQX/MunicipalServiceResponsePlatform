import { I18nextProvider, startBrowserI18n } from '@msrp/i18n';
import { watchLinkToken } from '@msrp/ui/app';
import '@msrp/ui/tokens.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { portalRoutes } from './routes.tsx';
import { queryClient } from './session.ts';

const i18n = startBrowserI18n();
watchLinkToken();

const router = createBrowserRouter(portalRoutes);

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
