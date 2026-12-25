import { ProblemError } from '@msrp/service-kit';

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const notFound = () => new ProblemError(404, 'NOT_FOUND', 'File not found');
export const invalid = (field: string) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', undefined, undefined, [
    { field, reason: 'INVALID' },
  ]);
export const conflict = (detail: string) =>
  new ProblemError(409, 'CONFLICT', 'The file is in another state', detail);
export const overLimit = () =>
  new ProblemError(422, 'MEDIA_LIMIT_EXCEEDED', 'The file is too large', undefined, undefined, [
    { field: 'size', reason: 'INVALID' },
  ]);
export const noPlace = (seconds: number) =>
  new ProblemError(
    429,
    'RATE_LIMITED',
    'Too many files that are not attached to a complaint',
    undefined,
    seconds,
  );
export const catalogDown = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'Service is temporarily unavailable');
export const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Service is temporarily unavailable');
