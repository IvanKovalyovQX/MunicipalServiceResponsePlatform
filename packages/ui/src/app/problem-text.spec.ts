import { createI18n } from '@msrp/i18n';
import { expect, test } from 'vitest';
import { ApiError } from '../http.ts';
import { fieldText, problemText } from './problem-text.ts';

const { t } = createI18n('en');

test('AC-69 D-07: says how long to wait, rounded up to minutes', () => {
  const error = new ApiError(429, 'RATE_LIMITED', { retryAfter: 61 });
  expect(problemText(t, error)).toContain('2 min');
});

test.each([
  ['network failure', new TypeError('Failed to fetch'), 'problem.network'],
  ['502 without a body', new ApiError(502, undefined), 'problem.temporary'],
  ['503', new ApiError(503, 'SERVICE_UNAVAILABLE'), 'problem.temporary'],
  ['unexpected error', new ApiError(500, 'INTERNAL_ERROR'), 'problem.unknown'],
] as const)('AC-NFR-10: %s', (_name, error, key) => {
  expect(problemText(t, error)).toBe(t(key));
});

test('AC-02: a field error is specific where it helps and general elsewhere', () => {
  expect(fieldText(t, 'password', 'TOO_SHORT')).toBe(t('fieldError.passwordShort'));
  expect(fieldText(t, 'name', 'REQUIRED')).toBe(t('fieldError.REQUIRED'));
  expect(fieldText(t, 'name', 'INVALID')).toBe(t('fieldError.INVALID'));
  expect(fieldText(t, 'mediaIds[1]', 'FILE_FAILED')).toBe(t('fieldError.INVALID'));
  expect(fieldText(t, 'name', undefined)).toBeUndefined();
});
