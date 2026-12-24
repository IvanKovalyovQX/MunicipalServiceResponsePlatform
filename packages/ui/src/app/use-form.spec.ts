import { expect, test } from 'vitest';
import { ApiError } from '../http.ts';
import { serverReasons } from './use-form.ts';

const fields = ['email', 'password'] as const;

test('AC-02: puts a server error at its field', () => {
  const errors = [{ field: 'password', reason: 'COMMON_PASSWORD' as const }];
  const error = new ApiError(422, 'PASSWORD_REJECTED', { errors });
  expect(serverReasons(error, fields)).toEqual({ password: 'COMMON_PASSWORD' });
});

test('a refused password without details is still shown at the password', () => {
  expect(serverReasons(new ApiError(422, 'PASSWORD_REJECTED'), fields)).toEqual({
    password: 'INVALID',
  });
});

test('an error about a field that the form does not have is a general failure', () => {
  const errors = [{ field: 'returnTo', reason: 'INVALID' as const }];
  expect(serverReasons(new ApiError(400, 'VALIDATION_FAILED', { errors }), fields)).toBeUndefined();
  expect(serverReasons(new TypeError('Failed to fetch'), fields)).toBeUndefined();
});
