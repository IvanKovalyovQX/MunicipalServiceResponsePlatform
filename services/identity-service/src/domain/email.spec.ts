import { expect, test } from 'vitest';
import { normalizeEmail } from './email.ts';

test.each([
  ['olena@example.test', 'olena@example.test'],
  [' OLENA@Example.test ', 'olena@example.test'],
  ['o.lena+city@sub.example.test', 'o.lena+city@sub.example.test'],
])('DF-02: accepts %j', (value, expected) => expect(normalizeEmail(value)).toBe(expected));

test.each([
  'not-an-email',
  '',
  'a@b',
  'a b@example.test',
  'a@example.test,b@example.test',
  'a@example.test\r\nBcc: b@example.test',
  'Name <a@example.test>',
  `${'a'.repeat(242)}@example.test`,
])('DF-02: refuses %j', (value) => expect(normalizeEmail(value)).toBeNull());

test('DF-02: 254 characters is the longest address', () => {
  expect(normalizeEmail(`${'a'.repeat(241)}@example.test`)).toHaveLength(254);
});
