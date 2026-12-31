import { describeError } from '@msrp/service-kit';
import { DeliveryError } from '../domain/delivery-error.ts';

/** Why an attempt failed, for the table and the log. Never holds a value. */
export function codeOf(error: unknown): string {
  if (error instanceof DeliveryError) return error.code;
  const { code, type } = describeError(error);
  return code ?? type;
}
