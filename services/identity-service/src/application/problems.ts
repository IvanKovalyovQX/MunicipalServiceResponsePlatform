import type { FieldError } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';

export const invalidFields = (errors: readonly FieldError[]) =>
  new ProblemError(400, 'VALIDATION_FAILED', 'Invalid request', undefined, undefined, errors);
/** One answer for a wrong password, an unknown, blocked or deleted account (DF-08, DF-19). */
export const invalidCredentials = () =>
  new ProblemError(401, 'INVALID_CREDENTIALS', 'The email or password is wrong');
export const invalidToken = () =>
  new ProblemError(400, 'TOKEN_INVALID', 'This link or step is no longer valid');
export const unauthenticated = () =>
  new ProblemError(401, 'UNAUTHENTICATED', 'Sign in to continue');
export const forbidden = () => new ProblemError(403, 'FORBIDDEN', 'Not allowed');
export const notFound = () => new ProblemError(404, 'NOT_FOUND', 'Not found');
export const conflict = (title: string) => new ProblemError(409, 'CONFLICT', title);
