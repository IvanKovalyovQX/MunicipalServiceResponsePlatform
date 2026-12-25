/** The place in a list after which the next page starts. */
export interface Position {
  /** 0 for closed complaints in a history, 1 for the rest. Other lists have one group. */
  readonly group: 0 | 1;
  readonly at: Date;
  readonly id: string;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** The end of the year 9999. The database has no later dates in this format. */
const LAST_MS = 253_402_300_799_999;

/** `scope` names the list, so that a cursor works only where it was made. */
export const encodePosition = (scope: string, { group, at, id }: Position): string =>
  Buffer.from(JSON.stringify([scope, group, at.getTime(), id])).toString('base64url');

/** Null for anything that `encodePosition` did not make for this list. */
export function decodePosition(scope: string, cursor: string): Position | null {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString());
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [madeFor, group, ms, id] = value as unknown[];
  if (madeFor !== scope || (group !== 0 && group !== 1)) return null;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  if (typeof ms !== 'number' || !Number.isInteger(ms) || ms < 0 || ms > LAST_MS) return null;
  return { group, at: new Date(ms), id };
}
