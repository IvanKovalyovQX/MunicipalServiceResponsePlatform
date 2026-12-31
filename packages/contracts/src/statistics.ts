import type { AnalyticsPart, Locale } from './index.ts';

/** ANL-02: a month, a quarter or a year. */
export const PERIOD_FORMAT = /^20\d{2}(?:-(?:0[1-9]|1[0-2]|Q[1-4]))?$/;

/** Shown where a figure cannot be worked out. A screen reader needs words instead. */
export const NO_FIGURE = '—';
/** U+2212, not a hyphen. */
const MINUS = '−';

const HOUR = 3_600;
const HOURS_OF_DAY = 24;
const WORDS = {
  en: { of: 'of', point: '.', points: 'pp', day: 'd', hour: 'h', short: 'less than an hour' },
  uk: { of: 'з', point: ',', points: 'в. п.', day: 'дн', hour: 'год', short: 'менше години' },
} as const satisfies Record<Locale, object>;

/** Half up, on whole numbers: a fraction such as 0.15 is not exact. */
const divide = (value: number, by: number) => Math.floor((2 * value + by) / (2 * by));

/** A part of a whole in tenths of a percent. Null without a whole. */
const shareOf = (part: number, whole: number) => (whole === 0 ? null : divide(part * 1_000, whole));

/** The average in whole hours, 0 for less than one. Null without a resolution. */
function averageOf(seconds: number, count: number): number | null {
  if (count === 0) return null;
  return seconds < count * HOUR ? 0 : divide(seconds, count * HOUR);
}

const tenths = (value: number, locale: Locale) =>
  `${Math.floor(value / 10)}${WORDS[locale].point}${value % 10}`;

function duration(hours: number, locale: Locale): string {
  const { day, hour } = WORDS[locale];
  const days = Math.floor(hours / HOURS_OF_DAY);
  const rest = hours % HOURS_OF_DAY;
  const parts = [days > 0 && `${days} ${day}`, (rest > 0 || days === 0) && `${rest} ${hour}`];
  return parts.filter(Boolean).join(' ');
}

/** The difference of two shown values, so that a reader gets the same by subtracting them. */
function difference(
  current: number | null,
  previous: number | null,
  format: (size: number) => string,
): string {
  if (current === null || previous === null) return NO_FIGURE;
  const change = current - previous;
  const sign = change > 0 ? '+' : change < 0 ? MINUS : '';
  return sign + format(Math.abs(change));
}

export interface Part {
  readonly part: number;
  readonly whole: number;
}
export interface Average {
  readonly seconds: number;
  readonly count: number;
}

/** `33.3% (1 of 3)` */
export function formatShare({ part, whole }: Part, locale: Locale): string {
  const share = shareOf(part, whole);
  if (share === null) return NO_FIGURE;
  return `${tenths(share, locale)}% (${part} ${WORDS[locale].of} ${whole})`;
}

/** `25 d 16 h`: to the nearest hour, a day has 24 of them. */
export function formatAverage({ seconds, count }: Average, locale: Locale): string {
  const hours = averageOf(seconds, count);
  if (hours === null) return NO_FIGURE;
  return hours === 0 ? WORDS[locale].short : duration(hours, locale);
}

export const formatCountDifference = (current: number, previous: number): string =>
  difference(current, previous, String);

/** In percentage points: `+8.3 pp` */
export const formatShareDifference = (current: Part, previous: Part, locale: Locale): string =>
  difference(
    shareOf(current.part, current.whole),
    shareOf(previous.part, previous.whole),
    (size) => `${tenths(size, locale)} ${WORDS[locale].points}`,
  );

export const formatAverageDifference = (
  current: Average,
  previous: Average,
  locale: Locale,
): string =>
  difference(
    averageOf(current.seconds, current.count),
    averageOf(previous.seconds, previous.count),
    (size) => duration(size, locale),
  );

/** What the functions above show, as numbers to calculate with. Null without a figure. */
const toPercent = (inTenths: number | null) => (inTenths === null ? null : inTenths / 10);
const subtract = (current: number | null, previous: number | null) =>
  current === null || previous === null ? null : current - previous;

/** `33.3` */
export const percentOf = ({ part, whole }: Part): number | null => toPercent(shareOf(part, whole));
/** Whole hours, 0 for less than one. */
export const hoursOf = ({ seconds, count }: Average): number | null => averageOf(seconds, count);

/** Of the shown values. Subtracted in tenths: 33.3 - 16.7 is not exact. */
export const percentDifference = (current: Part, previous: Part): number | null =>
  toPercent(subtract(shareOf(current.part, current.whole), shareOf(previous.part, previous.whole)));
export const hoursDifference = (current: Average, previous: Average): number | null =>
  subtract(hoursOf(current), hoursOf(previous));

/** After everything that has a name, in this order. */
const WITHOUT_NAME = ['unknown', 'none'];

/**
 * Districts or departments by name in the language shown. With one name, the active one comes
 * first.
 */
export function inOrder(parts: readonly AnalyticsPart[], locale: Locale): AnalyticsPart[] {
  const { compare } = new Intl.Collator(locale);
  return parts.toSorted((one, other) => {
    if (one.name === null || other.name === null) {
      return WITHOUT_NAME.indexOf(one.id) - WITHOUT_NAME.indexOf(other.id);
    }
    return (
      compare(one.name[locale], other.name[locale]) ||
      Number(other.isActive) - Number(one.isActive) ||
      (one.id < other.id ? -1 : 1)
    );
  });
}
