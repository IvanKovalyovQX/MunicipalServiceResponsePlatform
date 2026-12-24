import type { City, GeoObject, ObjectSearchItem } from '@msrp/contracts';
import { createI18n, toLocale, type Locale, type TFunction } from '@msrp/i18n';

/** Test data and helpers for stories only. */
export interface Language {
  readonly t: TFunction;
  readonly locale: Locale;
}
/** The language that a story is shown in. The previous story may have left either one. */
export function languageOf(globals: Record<string, unknown>): Language {
  const locale = toLocale(String(globals.locale));
  return { t: createI18n(locale).t, locale };
}

/** The language that the reader changes to. */
export const otherLanguage = ({ locale }: Language): Language =>
  languageOf({ locale: locale === 'uk' ? 'en' : 'uk' });

const DISTRICT = { uk: 'Західний район', en: 'West District' };
export const house: GeoObject = {
  id: 'house',
  cityId: 'city',
  districtId: 'west',
  districtName: DISTRICT,
  type: 'BUILDING',
  status: 'ACTIVE',
  title: { uk: 'вулиця Центральна, 6', en: 'Tsentralna Street, 6' },
  detail: null,
  bbox: [0, 0, 1, 1],
};
export const section: GeoObject = {
  ...house,
  id: 'section',
  type: 'STREET_SEGMENT',
  title: { uk: 'вулиця Центральна', en: 'Tsentralna Street' },
  detail: {
    uk: 'між: вулиця Західна і провулок Тихий',
    en: 'between vulytsia Zakhidna and provulok Tykhyi',
  },
};
export const secondSection: GeoObject = {
  ...section,
  id: 'second-section',
  detail: { uk: 'перехрестя: вулиця Західна', en: 'crossing vulytsia Zakhidna' },
};
export const park: GeoObject = {
  ...house,
  id: 'park',
  type: 'AREA',
  title: { uk: 'Тестовий парк', en: 'Testovyi park' },
};
export const unnamed: GeoObject = {
  ...house,
  id: 'unnamed',
  title: {
    uk: 'Будівля без адреси (поруч: вулиця Центральна, 6)',
    en: 'Building without an address (near Tsentralna Street, 6)',
  },
};
/** As long as the longest names of a real city, with a word that has no place to break. */
export const long: GeoObject = {
  ...section,
  id: 'long',
  title: {
    uk: 'вулиця Академіка Героїв-Прикордонників-Північнокримськоканальських Добровольчого батальйону Чорноморської флотилії',
    en: 'vulytsia Akademika Heroiv-Prykordonnykiv-Pivnichnokrymskokanalskykh Dobrovolchoho batalionu Chornomorskoi flotylii',
  },
};

export const asResult = (
  { id, type, districtId, districtName, title, detail, bbox }: GeoObject,
  change?: Partial<ObjectSearchItem>,
): ObjectSearchItem => ({
  ...{ id, type, districtId, districtName, title, detail, bbox },
  ...{ kind: 'OBJECT', segmentCount: null, ...change },
});
export const street = asResult(section, { kind: 'STREET', detail: null, segmentCount: 2 });
export const houses = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => {
    const number = from + index;
    const title = { uk: `вулиця Центральна, ${number}`, en: `Tsentralna Street, ${number}` };
    return asResult({ ...house, id: `house-${number}`, title });
  });

const city = (id: string, uk: string, en: string): City => ({
  id,
  name: { uk, en },
  timezone: 'Europe/Kyiv',
  bbox: [0, 0, 1, 1],
  tilesUrl: 'http://localhost/city.pmtiles',
});
export const cities = [
  city('first', 'Тестове місто', 'Test City'),
  city('second', 'Друге тестове місто', 'Second Test City'),
];
