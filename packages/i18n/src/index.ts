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

/** What the person has chosen in this browser, if anything. Another tab may have changed it. */
export function storedLocale(): Locale | undefined {
  try {
    const stored = localStorage.getItem(LOCALE_KEY);
    return LOCALES.find((locale) => locale === stored);
  } catch {
    // There is no storage, or it is forbidden.
    return undefined;
  }
}

/** For an account and its emails: never a language that the person only happened to be shown. */
export const accountLocale = (): Locale => storedLocale() ?? DEFAULT_LOCALE;

/**
 * For the language switch, also for the language that is shown already. Everything else that calls
 * `changeLanguage` shows a language and saves nothing.
 */
export function chooseLocale(instance: i18n, locale: Locale): void {
  // First, because what is drawn again may read it.
  localStorage.setItem(LOCALE_KEY, locale);
  void instance.changeLanguage(locale);
}

/** The language of the page: the one chosen in this browser. It is always in `<html lang>`. */
export function startBrowserI18n(): i18n {
  const instance = createI18n(accountLocale());
  document.documentElement.lang = instance.language;
  instance.on('languageChanged', (locale) => {
    document.documentElement.lang = locale;
  });
  return instance;
}
