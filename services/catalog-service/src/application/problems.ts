import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

const withErrors = (errors: readonly FieldError[]) => [undefined, undefined, errors] as const;

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'The catalog is temporarily unavailable');
export const cityNotFound = () => new ProblemError(404, 'NOT_FOUND', 'City not found');
export const categoryNotFound = () => new ProblemError(404, 'NOT_FOUND', 'Category not found');
export const badRequest = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
export const invalidFields = (errors: readonly FieldError[]) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', ...withErrors(errors));
export const invalid = (field: string, reason: FieldError['reason'] = 'INVALID') =>
  invalidFields([{ field, reason }]);
export const conflict = (errors: readonly FieldError[]) =>
  new ProblemError(409, 'CONFLICT', 'This is not possible now', ...withErrors(errors));
export const versionConflict = () =>
  new ProblemError(409, 'VERSION_CONFLICT', 'The category has changed');
