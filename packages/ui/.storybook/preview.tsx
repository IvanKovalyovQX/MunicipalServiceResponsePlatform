import { createI18n, I18nextProvider, LOCALES, toLocale } from '@msrp/i18n';
import type { Preview } from '@storybook/react-vite';
import { useEffect, useMemo, type ReactNode } from 'react';
import '../src/tokens.css';

function Localised({ locale, children }: { locale: string; children: ReactNode }) {
  const i18n = useMemo(() => createI18n(toLocale(locale)), [locale]);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}

const preview: Preview = {
  globalTypes: {
    locale: { toolbar: { title: 'Language', icon: 'globe', items: [...LOCALES] } },
  },
  initialGlobals: { locale: 'uk' },
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story, { globals }) => (
      <Localised locale={toLocale(String(globals.locale))}>
        <Story />
      </Localised>
    ),
  ],
};
export default preview;
