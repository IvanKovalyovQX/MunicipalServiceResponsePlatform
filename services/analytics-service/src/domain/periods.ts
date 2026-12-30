import { PERIOD_FORMAT } from '@msrp/contracts/statistics';

/** Days are `YYYY-MM-DD` of the city, both included. */
interface Days {
  readonly from: string;
  readonly to: string;
}
export interface Period extends Days {
  readonly id: string;
  readonly start: Date;
  /** Excluded. */
  readonly end: Date;
}
export interface Periods {
  readonly today: string;
  readonly current: Period & { readonly isUnfinished: boolean };
  /** What the current one is compared with (S2-3). */
  readonly previous: Period;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** A day begins somewhere on Earth up to 14 hours before midnight of UTC, and 12 after it. */
const FARTHEST_MS = 15 * HOUR_MS;
const formats = new Map<string, Intl.DateTimeFormat>();

/** The day of a city at a moment. */
export function dayAt(moment: Date, timeZone: string): string {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
    formats.set(timeZone, format);
  }
  return format.format(moment);
}

/** The first moment of a day: where the date changes, whatever the clocks do that day. */
function startOf(day: string, timeZone: string): Date {
  const midnight = Date.parse(day);
  let before = midnight - FARTHEST_MS;
  let after = midnight + FARTHEST_MS;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (dayAt(new Date(middle), timeZone) >= day) after = middle;
    else before = middle;
  }
  return new Date(after);
}

/** Of the calendar only, so without a time zone. */
const addDays = (day: string, count: number) =>
  new Date(Date.parse(day) + count * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

interface Calendar extends Days {
  readonly id: string;
  readonly previousId: string;
}

const two = (value: number) => String(value).padStart(2, '0');

/** `id` has the format of a period. */
function calendarOf(id: string): Calendar {
  const year = Number(id.slice(0, 4));
  const rest = id.slice(5);
  /** From the first day of a month to the last one of another, which may be of the next year. */
  const days = (first: number, months: number): Days => ({
    from: `${year}-${two(first)}-01`,
    to: new Date(Date.UTC(year, first - 1 + months, 0)).toISOString().slice(0, 10),
  });
  if (rest === '') return { id, previousId: `${year - 1}`, ...days(1, 12) };
  if (rest.startsWith('Q')) {
    const quarter = Number(rest.slice(1));
    const previousId = quarter === 1 ? `${year - 1}-Q4` : `${year}-Q${quarter - 1}`;
    return { id, previousId, ...days(quarter * 3 - 2, 3) };
  }
  const month = Number(rest);
  const previousId = month === 1 ? `${year - 1}-12` : `${year}-${two(month - 1)}`;
  return { id, previousId, ...days(month, 1) };
}

/**
 * The borders of a period and of the one before it (ANL-02). Without `id`: the present month. Null
 * for a period that has not begun in the city yet.
 */
export function periodsAt(id: string | undefined, now: Date, timeZone: string): Periods | null {
  if (id !== undefined && !PERIOD_FORMAT.test(id)) throw new Error('Not a period');
  const today = dayAt(now, timeZone);
  const { previousId, ...current } = calendarOf(id ?? today.slice(0, 7));
  if (current.from > today) return null;
  const { from, to, id: beforeId } = calendarOf(previousId);
  const isUnfinished = today <= current.to;
  // Today is one of the days that are compared. A shorter period before is compared whole.
  const sameDays = addDays(from, daysBetween(current.from, today));
  const lastDay = isUnfinished && sameDays < to ? sameDays : to;
  const start = startOf(current.from, timeZone);
  return {
    today,
    current: {
      ...{ ...current, isUnfinished, start },
      to: isUnfinished ? today : current.to,
      end: isUnfinished ? now : startOf(addDays(current.to, 1), timeZone),
    },
    previous: {
      ...{ id: beforeId, from, to: lastDay, start: startOf(from, timeZone) },
      end: startOf(addDays(lastDay, 1), timeZone),
    },
  };
}
