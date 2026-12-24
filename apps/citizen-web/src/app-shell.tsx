import { useHeadingFocus } from '@msrp/ui';
import { Outlet, useLocation } from 'react-router';
import { SessionProvider } from './session.tsx';

export function AppShell() {
  useHeadingFocus(useLocation().pathname);
  return (
    <SessionProvider>
      <Outlet />
    </SessionProvider>
  );
}
