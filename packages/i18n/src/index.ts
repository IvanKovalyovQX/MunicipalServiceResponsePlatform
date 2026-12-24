import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en } from './locales/en.ts';
import { uk } from './locales/uk.ts';

export type { TFunction } from 'i18next';
export { I18nextProvider, useTranslation } from 'react-i18next';

export const LOCALES = ['uk', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'uk';

export const resources = { uk: { translation: uk }, en: { translation: en } };

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof uk };
  }
}

export function toLocale(value: string | null | undefined): Locale {
  return LOCALES.find((locale) => locale === value) ?? DEFAULT_LOCALE;
}

export function createI18n(locale: Locale): i18n {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: LOCALES,
    resources,
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return instance;
}

const LOCALE_KEY = 'msrp.locale';

/** The language of the page: remembered in the browser and set in `<html lang>`. */
export function startBrowserI18n(): i18n {
  const instance = createI18n(toLocale(localStorage.getItem(LOCALE_KEY)));
  document.documentElement.lang = instance.language;
  instance.on('languageChanged', (locale) => {
    localStorage.setItem(LOCALE_KEY, locale);
    document.documentElement.lang = locale;
  });
  return instance;
}
