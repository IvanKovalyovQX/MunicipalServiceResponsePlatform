import type { ComplaintEvent } from './complaint-facts.ts';

const TIME = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?(?:\.\d+)?Z$/;

/**
 * Whether the calendar has this moment. `Date` alone does not tell: it moves 30 February and 24:00
 * to the next day. PostgreSQL has no year 0.
 */
export function isRealTime(text: string): boolean {
  const [, minutes, seconds = ':00'] = TIME.exec(text) ?? [];
  const time = new Date(text);
  if (!minutes || minutes.startsWith('0000') || Number.isNaN(time.getTime())) return false;
  return time.toISOString().startsWith(minutes + seconds);
}

/** The name of the first time that is no moment, or null. */
export function impossibleTime({ occurredAt, data }: ComplaintEvent): string | null {
  const times = Object.entries({ occurredAt, ...data }).filter(([name]) => name.endsWith('At'));
  return times.find(([, value]) => !isRealTime(String(value)))?.[0] ?? null;
}
