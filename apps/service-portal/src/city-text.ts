import type { Locale, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';

/** A city as it is written on a screen. */
export interface NamedCity {
  readonly name: LocalizedText;
  /** False only for a city that an admin has disabled. Absent when that is not known. */
  readonly enabled?: boolean;
  /** True only for a city that was never opened. It is not enabled, and not a disabled one. */
  readonly awaitsOpening?: boolean;
}

/** The name of a city, with a mark when it is not open. Files take the plain name. */
export function useCityText(): (city: NamedCity) => string {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return ({ name, enabled, awaitsOpening }) => {
    if (enabled !== false) return name[locale];
    const mark = awaitsOpening ? 'awaitsOpening' : 'disabled';
    return t(`portal.city.${mark}`, { name: name[locale] });
  };
}

export const byCityName =
  (locale: Locale) =>
  (a: NamedCity, b: NamedCity): number =>
    a.name[locale].localeCompare(b.name[locale], locale);
