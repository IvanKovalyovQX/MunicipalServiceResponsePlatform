import type { Locale, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';

/** A city as it is written on a screen. */
export interface NamedCity {
  readonly name: LocalizedText;
  /** False only for a city that an admin has disabled. Absent when that is not known. */
  readonly enabled?: boolean;
}

/** The name of a city, with a mark when it is disabled. Files take the plain name. */
export function useCityText(): (city: NamedCity) => string {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return ({ name, enabled }) =>
    enabled === false ? t('portal.city.disabled', { name: name[locale] }) : name[locale];
}

export const byCityName =
  (locale: Locale) =>
  (a: NamedCity, b: NamedCity): number =>
    a.name[locale].localeCompare(b.name[locale], locale);
