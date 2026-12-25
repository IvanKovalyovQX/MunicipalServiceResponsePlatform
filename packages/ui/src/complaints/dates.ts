import type { Locale } from '@msrp/i18n';

const REGION = { uk: 'uk-UA', en: 'en-GB' } as const;

/** Times are those of the city, wherever the reader is (NFR-01). */
export const formatDay = (time: string | Date, timeZone: string, locale: Locale): string =>
  new Intl.DateTimeFormat(REGION[locale], { dateStyle: 'long', timeZone }).format(new Date(time));

/** A moment of the next days, so without the year. */
export const formatMoment = (time: string | Date, timeZone: string, locale: Locale): string =>
  new Intl.DateTimeFormat(REGION[locale], {
    ...{ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
    timeZone,
  }).format(new Date(time));

/** A moment of any year. */
export const formatTime = (time: string | Date, timeZone: string, locale: Locale): string =>
  new Intl.DateTimeFormat(REGION[locale], {
    ...{ dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' },
    timeZone,
  }).format(new Date(time));
