import type { City } from '@msrp/contracts';
import { storedLocale, useTranslation, type Locale } from '@msrp/i18n';
import { createContext, useContext, useEffectEvent, useLayoutEffect } from 'react';

/** The default language of each city that was visited since the application was loaded. */
export type TakenLanguages = Map<string, Locale>;
/** Without it, as for a single page in a story, a city has the default that was read last. */
export const TakenLanguagesContext = createContext<TakenLanguages | null>(null);

/**
 * NFR-01: the language for a person who comes to a page of this city. Nothing when the city or its
 * default is not known. A default that was taken stays until the application is loaded again, so
 * that a change by an admin does not reach somebody who is reading or writing.
 */
export function languageFor(
  city: Pick<City, 'id' | 'defaultLanguage'> | undefined,
  choice: Locale | undefined,
  taken: TakenLanguages,
): Locale | undefined {
  if (!city) return undefined;
  const language = taken.get(city.id) ?? city.defaultLanguage;
  if (language) taken.set(city.id, language);
  return choice ?? language;
}

/** For the public pages of a city. The language that it shows is not a choice and is not saved. */
export function useCityLanguage(city: City | undefined): void {
  const { i18n } = useTranslation();
  const taken = useContext(TakenLanguagesContext);
  const arrive = useEffectEvent(() => {
    const language = languageFor(city, storedLocale(), taken ?? new Map<string, Locale>());
    if (language && language !== i18n.language) void i18n.changeLanguage(language);
  });
  const id = city?.id;
  // Before the heading of a new page gets the focus.
  useLayoutEffect(() => {
    if (id !== undefined) arrive();
  }, [id]);
}
