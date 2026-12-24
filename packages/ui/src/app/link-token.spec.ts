import { expect, test } from 'vitest';
import { tokenFromHash } from './link-token.ts';

test.each([
  ['#t=abc.DEF-_1', 'abc.DEF-_1'],
  ['#t=', ''],
  ['#section', undefined],
  ['', undefined],
])('AC-79 NOT-06: token in the fragment %s', (hash, token) => {
  expect(tokenFromHash(hash)).toBe(token);
});
