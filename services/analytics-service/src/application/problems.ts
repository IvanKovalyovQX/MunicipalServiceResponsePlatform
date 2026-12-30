import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
export const notFound = () => new ProblemError(404, 'NOT_FOUND', 'Not found');
export const invalid = (field: string, reason: FieldError['reason'] = 'INVALID') =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', undefined, undefined, [
    { field, reason },
  ]);
export const badRequest = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Service is temporarily unavailable');
