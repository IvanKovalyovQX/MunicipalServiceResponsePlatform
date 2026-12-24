import { expect, test } from 'vitest';
import { checkEmail, checkName, checkNewPassword, collect } from './validation.ts';

test.each([
  ['', 'REQUIRED'],
  ['a'.repeat(11), 'TOO_SHORT'],
  ['a'.repeat(12), undefined],
  ['🙂'.repeat(11), 'TOO_SHORT'],
  ['🙂'.repeat(128), undefined],
  ['a'.repeat(129), 'TOO_LONG'],
])('AC-02 AUTH-01: new password %#', (value, reason) => {
  expect(checkNewPassword(value)).toBe(reason);
});

test.each([
  [' ', 'REQUIRED'],
  ['П', undefined],
  ['П'.repeat(100), undefined],
  ['П'.repeat(101), 'TOO_LONG'],
])('AC-32 STF-01: name %#', (value, reason) => {
  expect(checkName(value)).toBe(reason);
});

test.each([
  ['', 'REQUIRED'],
  ['not-an-email', 'INVALID'],
  ['a b@example.test', 'INVALID'],
  [`${'a'.repeat(243)}@example.test`, 'INVALID'],
  [' OLENA@example.test ', undefined],
])('AC-32 STF-01: email %#', (value, reason) => {
  expect(checkEmail(value)).toBe(reason);
});

test('keeps only the fields with a problem', () => {
  expect(collect({ email: 'INVALID', name: undefined })).toEqual({ email: 'INVALID' });
});
