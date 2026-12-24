import { expect, test } from 'vitest';
import { googlePath, returnPathFrom, safeReturnPath, withReturnPath } from './return-path.ts';

test.each([
  '/',
  '/cities/a/districts/b',
  '/cities/a?tab=list&page=2',
  '/cities/a#map',
  '/cities/a/districts/b?object=5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01',
  '/cities/a/districts/b?street=5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01&object=c',
  '/search?q=50%25',
  '/search?next=https://example.test',
])('AC-24 AUTH-05: keeps the application path %s', (value) => {
  expect(safeReturnPath(value)).toBe(value);
});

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
  '//evil.example/cities/a?object=b',
  '/%2Fevil.example?object=b',
  '/%2e%2e//evil.example',
  '/%E0%A4%A',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'java\nscript:alert(1)',
  'data:text/html,x',
  '@evil.example',
])('AC-26 AUTH-05: replaces %j with /', (value) => {
  expect(safeReturnPath(value)).toBe('/');
});

test('AC-24: remembers the page where sign-in started', () => {
  expect(returnPathFrom({ pathname: '/cities/a', search: '?x=1' })).toBe('/cities/a?x=1');
});

test('AC-25: keeps the return path while moving between sign-in pages', () => {
  const search = '?returnTo=%2Fcities%2Fa';
  expect(returnPathFrom({ pathname: '/register', search })).toBe('/cities/a');
  expect(withReturnPath('/sign-in', '/cities/a')).toBe('/sign-in?returnTo=%2Fcities%2Fa');
  expect(withReturnPath('/sign-in', '/')).toBe('/sign-in');
});

test('AC-26: a hostile address in the sign-in page address is dropped', () => {
  const search = '?returnTo=%2F%2Fevil.example';
  expect(returnPathFrom({ pathname: '/sign-in', search })).toBe('/');
});

test('AC-24 DF-25: Google sign-in gets the return path and the interface language', () => {
  expect(googlePath('/cities/a?x=1', 'en')).toBe(
    '/api/v1/auth/google?returnTo=%2Fcities%2Fa%3Fx%3D1&locale=en',
  );
});
