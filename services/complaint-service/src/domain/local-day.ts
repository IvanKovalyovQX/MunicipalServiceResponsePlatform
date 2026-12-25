export interface LocalDay {
  readonly start: Date;
  /** The first moment of the next day. */
  readonly end: Date;
}

/** Longer than any day, also one of 25 hours. */
const SEARCH_MS = 30 * 3_600_000;
const formats = new Map<string, Intl.DateTimeFormat>();

function dateIn(timeZone: string): (ms: number) => string {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
    formats.set(timeZone, format);
  }
  return (ms) => format.format(ms);
}

/**
 * The calendar day of a city (CMP-10). The date is what changes at midnight, whatever the clocks
 * do that day, so the borders are found where the date changes.
 */
export function localDay(now: Date, timeZone: string): LocalDay {
  const date = dateIn(timeZone);
  const at = now.getTime();
  const today = date(at);
  /** The first moment that is on the same side as `after`. The sides differ in being today. */
  const border = (before: number, after: number) => {
    const isAfterToday = date(after) === today;
    while (after - before > 1) {
      const middle = Math.floor((before + after) / 2);
      if ((date(middle) === today) === isAfterToday) after = middle;
      else before = middle;
    }
    return new Date(after);
  };
  return { start: border(at - SEARCH_MS, at), end: border(at, at + SEARCH_MS) };
}
