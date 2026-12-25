import { isUuid, ProblemError } from '@msrp/service-kit';
import { invalid } from '../application/problems.ts';

type Check<T> = (value: unknown) => value is T;
type Fields = Readonly<Record<string, Check<unknown>>>;
type Values<F extends Fields> = {
  [K in keyof F]: F[K] extends Check<infer T> ? T : never;
};

export const oneOf =
  <const T extends string>(...allowed: T[]): Check<T> =>
  (value): value is T =>
    allowed.includes(value as T);
export const wholeNumber = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 1;
export const uuid: Check<string> = isUuid;
export const uuidList =
  (most: number): Check<string[]> =>
  (value): value is string[] =>
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= most &&
    value.every(isUuid) &&
    new Set(value.map((id) => id.toLowerCase())).size === value.length;
export const optional =
  <T>(check: Check<T>): Check<T | undefined> =>
  (value): value is T | undefined =>
    value === undefined || check(value);

/** Closed schemas: a field that the contract does not name is an error, not ignored. */
export function readBody<F extends Fields>(body: unknown, fields: F): Values<F> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', 'A JSON object is needed');
  }
  const values = body as Record<string, unknown>;
  for (const [name, check] of Object.entries(fields)) {
    if (!check(values[name])) throw invalid(name);
  }
  // The name is the client's own text, so it is not repeated.
  if (Object.keys(values).some((name) => !Object.hasOwn(fields, name))) {
    throw new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', 'Unknown field');
  }
  return values as Values<F>;
}
