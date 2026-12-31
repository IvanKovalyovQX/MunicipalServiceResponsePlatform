import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
export const notFound = () => new ProblemError(404, 'NOT_FOUND', 'Not found');
const invalidFields = (errors: FieldError[]) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', undefined, undefined, errors);
export const invalid = (field: string, reason: FieldError['reason'] = 'INVALID') =>
  invalidFields([{ field, reason }]);
export const allInvalid = (fields: readonly string[]) =>
  invalidFields(fields.map((field) => ({ field, reason: 'INVALID' })));
export const badRequest = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Service is temporarily unavailable');
