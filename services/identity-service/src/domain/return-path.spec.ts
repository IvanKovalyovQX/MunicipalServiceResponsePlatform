import { expect, test } from 'vitest';
import { safeReturnPath } from './return-path.ts';

test.each([
  '/',
  '/cities/1/districts/2',
  '/a?b=c#d',
  '/a?next=https://evil.example',
  '/search?q=50%25',
])('AC-24 AUTH-05: keeps %s', (value) => expect(safeReturnPath(value)).toBe(value));

// `apps/citizen-web/src/return-path.spec.ts` checks the same addresses.
test.each([
  undefined,
  null,
  '',
  'cities/a',
  'https://evil.example',
  'HTTPS://evil.example',
  '//evil.example',
  '///evil.example',
  '/\\evil.example',
  '\\\\evil.example',
  '/cities\\..\\evil',
  '/%2Fevil.example',
  '/%2f%2fevil.example',
  '/%5Cevil.example',
  '%2F%2Fevil.example',
  '/\t/evil.example',
  '/\n/evil.example',
  '\t//evil.example',
  ' //evil.example',
  '/.//evil.example',
  '/a/..//evil.example',
  '/%2e%2e//evil.example',
  '/%E0%A4%A',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'java\nscript:alert(1)',
  'data:text/html,x',
  '@evil.example',
  '/./\\evil.example',
  '/%2e//evil.example',
  'evil.example',
  ['/a'],
  `/${'a'.repeat(500)}`,
])('AC-26 AUTH-05: %j becomes the start page', (value) => {
  expect(safeReturnPath(value)).toBe('/');
});
