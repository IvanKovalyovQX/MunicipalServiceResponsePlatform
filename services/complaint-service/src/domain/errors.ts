export type DomainErrorCode =
  | 'CATEGORY_DISABLED'
  | 'DAILY_LIMIT_REACHED'
  | 'EVIDENCE_REQUIRED'
  | 'FILE_NOT_ACCEPTED'
  | 'FILE_PROCESSING'
  | 'FORBIDDEN'
  | 'INVALID_TRANSITION'
  | 'MEDIA_LIMIT_EXCEEDED'
  | 'NO_DEPARTMENT'
  | 'REOPEN_WINDOW_EXPIRED'
  | 'VALIDATION_FAILED'
  | 'VERSION_CONFLICT';

/** `detail` is for developers and must not contain user input. */
export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    readonly detail: string,
    /** The part of the command that is wrong, when there is one. */
    readonly field?: string,
    readonly reason: 'INVALID' | 'REQUIRED' | 'TOO_LONG' = 'INVALID',
  ) {
    super(`${code}: ${detail}`);
  }
}
