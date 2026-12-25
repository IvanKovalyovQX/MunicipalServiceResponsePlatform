import type { FieldReason } from '@msrp/contracts';
import type { TFunction } from '@msrp/i18n';
import { ApiError } from '../http.ts';

export function problemText(t: TFunction, error: unknown): string {
  if (!(error instanceof ApiError)) return t('problem.network');
  const { status, code, retryAfter } = error;
  if (code === 'RATE_LIMITED') {
    return retryAfter
      ? t('problem.rateLimitedFor', { minutes: Math.ceil(retryAfter / 60) })
      : t('problem.rateLimited');
  }
  if (status === 502 || status === 503) return t('problem.temporary');
  switch (code) {
    case 'INVALID_CREDENTIALS':
      return t('problem.credentials');
    case 'UNAUTHENTICATED':
      return t('problem.sessionEnded');
    case 'FORBIDDEN':
      return t('problem.forbidden');
    case 'TOKEN_INVALID':
      return t('problem.linkInvalid');
    case 'CSRF_REJECTED':
      return t('problem.refresh');
    default:
      return t('problem.unknown');
  }
}

const SPECIFIC = {
  'email.INVALID': 'fieldError.email',
  'password.TOO_SHORT': 'fieldError.passwordShort',
  'password.TOO_LONG': 'fieldError.passwordLong',
  'password.INVALID': 'fieldError.password',
  'name.TOO_LONG': 'fieldError.nameLong',
  'cityId.REQUIRED': 'fieldError.city',
  'role.REQUIRED': 'fieldError.role',
  'unitIds.REQUIRED': 'fieldError.units',
  'unitIds.INVALID': 'fieldError.unitsInvalid',
  'reason.TOO_LONG': 'fieldError.reasonLong',
  'code.INVALID': 'fieldError.code',
} as const;

/** Reasons about files and repeats belong to the complaint form, which names the file itself. */
const GENERAL = {
  REQUIRED: 'fieldError.REQUIRED',
  TOO_SHORT: 'fieldError.TOO_SHORT',
  TOO_LONG: 'fieldError.TOO_LONG',
  COMMON_PASSWORD: 'fieldError.COMMON_PASSWORD',
} as const;

export function fieldText(
  t: TFunction,
  field: string,
  reason: FieldReason | undefined,
): string | undefined {
  if (!reason) return undefined;
  const key = `${field}.${reason}`;
  if (key in SPECIFIC) return t(SPECIFIC[key as keyof typeof SPECIFIC]);
  return t(reason in GENERAL ? GENERAL[reason as keyof typeof GENERAL] : 'fieldError.INVALID');
}
