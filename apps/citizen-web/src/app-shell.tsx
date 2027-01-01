import { useHeadingFocus } from '@msrp/ui';
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { TakenLanguagesContext, type TakenLanguages } from './city-language.ts';
import { SessionProvider } from './session.tsx';

export function AppShell() {
  useHeadingFocus(useLocation().pathname);
  const [taken] = useState<TakenLanguages>(() => new Map());
  return (
    <SessionProvider>
      <TakenLanguagesContext value={taken}>
        <Outlet />
      </TakenLanguagesContext>
    </SessionProvider>
  );
}
