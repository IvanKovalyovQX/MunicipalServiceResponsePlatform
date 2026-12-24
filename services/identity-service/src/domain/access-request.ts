import type { FieldError, StaffRole } from '@msrp/contracts';
import { normalizeEmail } from './email.ts';

export const MAX_NAME_LENGTH = 100;
export const MAX_REASON_LENGTH = 500;

export interface AccessRequestFields {
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly unitIds: readonly string[];
}

/** STF-01. Returns the cleaned fields, or every field that has a problem. */
export function checkAccessRequest(
  fields: AccessRequestFields,
): AccessRequestFields | readonly FieldError[] {
  const errors: FieldError[] = [];
  const name = fields.name.trim();
  const email = normalizeEmail(fields.email);
  if (name === '') errors.push({ field: 'name', reason: 'REQUIRED' });
  // Control characters could change the headers or the look of an email.
  else if (/\p{Cc}/u.test(name)) errors.push({ field: 'name', reason: 'INVALID' });
  if ([...name].length > MAX_NAME_LENGTH) errors.push({ field: 'name', reason: 'TOO_LONG' });
  if (email === null) errors.push({ field: 'email', reason: 'INVALID' });
  if (fields.role === 'EXECUTOR' && fields.unitIds.length === 0) {
    errors.push({ field: 'unitIds', reason: 'REQUIRED' });
  }
  if (errors.length > 0 || email === null) return errors;
  return { ...fields, name, email };
}
