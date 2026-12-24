import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { checkPassword } from './password-policy.ts';

const list = new URL('../infrastructure/common-passwords.txt', import.meta.url);
const common = new Set(readFileSync(list, 'utf8').split('\n'));

test.each([
  ['11 characters', 'kqzvtbwmxpd', 'TOO_SHORT'],
  ['12 characters', 'kqzvtbwmxpdj', null],
  ['128 characters', 'kqzv'.repeat(32), null],
  ['129 characters', `${'kqzv'.repeat(32)}t`, 'TOO_LONG'],
  ['empty', '', 'TOO_SHORT'],
  ['11 emoji, which are 22 UTF-16 units', '🌻'.repeat(11), 'TOO_SHORT'],
  ['128 emoji', '🌻'.repeat(128), null],
  ['12 Cyrillic letters', 'сонячнагаван', null],
  ['a lowercase uncommon phrase', 'lamp river ox', null],
  ['a common number', '123456789012', 'COMMON_PASSWORD'],
  ['a common word', 'passwordpassword', 'COMMON_PASSWORD'],
  ['a common word in capitals', 'PasswordPassword', 'COMMON_PASSWORD'],
  ['a keyboard row', 'qwertyuiopas', 'COMMON_PASSWORD'],
])('AC-02 AUTH-01: %s', (_name, password, expected) => {
  expect(checkPassword(password, common)).toBe(expected);
});
