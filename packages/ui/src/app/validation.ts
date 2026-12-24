import type { FieldReason } from '@msrp/contracts';

export type Reasons<F extends string> = Partial<Record<F, FieldReason>>;

/** Length as people count it: an emoji is one character. */
const length = (value: string) => [...value].length;

/** Drops the fields that passed. */
export function collect<F extends string>(
  checks: Readonly<Record<F, FieldReason | undefined>>,
): Reasons<F> {
  return Object.fromEntries(
    Object.entries(checks).filter(([, reason]) => reason !== undefined),
  ) as Reasons<F>;
}

export const required = (value: string): FieldReason | undefined =>
  value.trim() === '' ? 'REQUIRED' : undefined;

/** Only obvious mistakes. The server has the last word, and the email proves the address. */
export const checkEmail = (value: string): FieldReason | undefined =>
  required(value) ??
  (/^[^\s@]+@[^\s@]+$/.test(value.trim()) && length(value.trim()) <= 254 ? undefined : 'INVALID');

export function checkNewPassword(value: string): FieldReason | undefined {
  if (value === '') return 'REQUIRED';
  if (length(value) < 12) return 'TOO_SHORT';
  return length(value) > 128 ? 'TOO_LONG' : undefined;
}

export const checkName = (value: string): FieldReason | undefined =>
  required(value) ?? (length(value.trim()) > 100 ? 'TOO_LONG' : undefined);
