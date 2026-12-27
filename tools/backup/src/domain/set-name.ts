const NAME = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/;
export const PARTIAL = '.partial';

/** UTC time of the first snapshot, for example 20261227T101500Z. */
export const setName = (takenAt: Date): string =>
  `${takenAt.toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z`;

export function timeOfSet(name: string): Date | null {
  const found = NAME.exec(name);
  if (!found) return null;
  const [, year, month, day, hour, minute, second] = found;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}Z`);
  return !Number.isNaN(date.getTime()) && setName(date) === name ? date : null;
}

export const isPartialName = (name: string): boolean =>
  name.endsWith(PARTIAL) && timeOfSet(name.slice(0, -PARTIAL.length)) !== null;
