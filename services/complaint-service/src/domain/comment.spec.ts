import { expect, test } from 'vitest';
import { commentProblem, MAX_COMMENT } from './comment.ts';

test.each([
  ['nothing', '', null],
  ['one character', 'a', null],
  ['the longest one', 'a'.repeat(MAX_COMMENT), null],
  ['an emoji as one character', '🚧'.repeat(MAX_COMMENT), null],
  ['spaces around it', `  ${'a'.repeat(MAX_COMMENT)}\n`, null],
  ['one character too many', 'a'.repeat(MAX_COMMENT + 1), 'TOO_LONG'],
  ['one emoji too many', '🚧'.repeat(MAX_COMMENT + 1), 'TOO_LONG'],
  ['U+0000', 'a\0b', 'INVALID'],
  ['half of an emoji', 'a\ud83d', 'INVALID'],
])('AC-68, D-10: a comment with %s', (_name, text, problem) => {
  expect(commentProblem(text)).toBe(problem);
});
