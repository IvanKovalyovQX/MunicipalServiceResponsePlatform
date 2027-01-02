import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

const withErrors = (errors: readonly FieldError[]) => [undefined, undefined, errors] as const;

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
export const cityNotFound = () => new ProblemError(404, 'NOT_FOUND', 'City not found');
export const districtNotFound = () => new ProblemError(404, 'NOT_FOUND', 'District not found');
export const updateNotFound = () => new ProblemError(404, 'NOT_FOUND', 'Map update not found');
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'The cities are temporarily unavailable');
export const complaintsUnavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Open complaints cannot be counted now');
export const badRequest = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
export const invalidFields = (errors: readonly FieldError[]) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', ...withErrors(errors));
export const conflict = (errors: readonly FieldError[]) =>
  new ProblemError(409, 'CONFLICT', 'This is not possible now', ...withErrors(errors));
export const notPossible = (detail: string) =>
  new ProblemError(409, 'CONFLICT', 'This is not possible now', detail);
export const versionConflict = () =>
  new ProblemError(409, 'VERSION_CONFLICT', 'The city has changed');
export const districtConflict = () =>
  new ProblemError(409, 'VERSION_CONFLICT', 'The district has changed');
export const draftConflict = () =>
  new ProblemError(409, 'VERSION_CONFLICT', 'The draft has changed');
