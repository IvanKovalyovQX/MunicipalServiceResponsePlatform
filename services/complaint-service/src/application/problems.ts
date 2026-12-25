import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';
import type { DomainError } from '../domain/errors.ts';

/** No detail and no waiting time. */
const none = [undefined, undefined] as const;

export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const notFound = (errors?: readonly FieldError[]) =>
  new ProblemError(404, 'NOT_FOUND', 'Not found', undefined, undefined, errors);
/** Always 410: a 404 could also come from a wrong address, and then the email is retried. */
export const nothingToSend = () => new ProblemError(410, 'NOT_FOUND', 'Nothing to send');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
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

const changed = (
  code: 'VERSION_CONFLICT' | 'INVALID_TRANSITION' | 'REOPEN_WINDOW_EXPIRED',
  title: string,
) => new ProblemError(409, code, title);
export const evidenceRequired = (errors?: readonly FieldError[]) =>
  new ProblemError(422, 'EVIDENCE_REQUIRED', 'Processed evidence is needed', ...none, errors);
export const tooMuchEvidence = () =>
  new ProblemError(422, 'MEDIA_LIMIT_EXCEEDED', 'Too many files', ...none, [
    { field: 'evidenceMediaIds', reason: 'INVALID' },
  ]);

/** What a refusal of the domain means for the person who asked. */
export function refusal({ code, field, message, reason }: DomainError): Error {
  switch (code) {
    case 'FORBIDDEN':
      return forbidden();
    case 'VERSION_CONFLICT':
      return changed(code, 'The complaint has changed');
    case 'INVALID_TRANSITION':
      return changed(code, 'This is not possible in the present status');
    case 'VALIDATION_FAILED':
      return field ? invalid(field, reason) : badRequest(message);
    case 'REOPEN_WINDOW_EXPIRED':
      return changed(code, 'The time for reopening has ended');
    case 'FILE_PROCESSING':
      return conflict('A file is still being processed', [
        { field: 'files', reason: 'FILE_PROCESSING' },
      ]);
    case 'CATEGORY_DISABLED':
      return new ProblemError(422, code, 'The category is disabled', ...none, [
        { field: 'categoryId', reason: 'INVALID' },
      ]);
    case 'NO_DEPARTMENT':
      return conflict('No active unit', [{ field: 'districtId', reason: 'NO_DEPARTMENT' }]);
    case 'EVIDENCE_REQUIRED':
      return evidenceRequired();
    case 'MEDIA_LIMIT_EXCEEDED':
      return tooMuchEvidence();
    default:
      return new Error(message);
  }
}
