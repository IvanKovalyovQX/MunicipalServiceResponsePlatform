import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const notFound = (errors?: readonly FieldError[]) =>
  new ProblemError(404, 'NOT_FOUND', 'Not found', undefined, undefined, errors);
export const invalid = (field: string, reason: FieldError['reason'] = 'INVALID') =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', undefined, undefined, [
    { field, reason },
  ]);
export const badRequest = (detail: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', detail);
export const conflict = (detail: string, errors?: readonly FieldError[]) =>
  new ProblemError(409, 'CONFLICT', 'This is not possible now', detail, undefined, errors);
export const reusedKey = () =>
  conflict('The key was used for another complaint', [
    { field: 'Idempotency-Key', reason: 'REUSED' },
  ]);
/** The same request is still running. */
export const stillRunning = () =>
  new ProblemError(409, 'CONFLICT', 'This is not possible now', 'Repeat the request', 1);
export const categoryDisabled = () =>
  new ProblemError(422, 'CATEGORY_DISABLED', 'The category takes no new complaints');
export const tooManyFiles = () =>
  new ProblemError(422, 'MEDIA_LIMIT_EXCEEDED', 'Too many files', undefined, undefined, [
    { field: 'mediaIds', reason: 'INVALID' },
  ]);
export const dailyLimit = (seconds: number) =>
  new ProblemError(429, 'DAILY_LIMIT_REACHED', 'No more complaints today', undefined, seconds);
export const upstreamDown = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'Service is temporarily unavailable');
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Service is temporarily unavailable');
