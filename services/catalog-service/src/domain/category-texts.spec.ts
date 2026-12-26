import { expect, test } from 'vitest';
import { normaliseText, reusedNames, textProblem } from './category-texts.ts';

test.each([
  ['  дорожнє   ПОКРИТТЯ ', 'дорожнє ПОКРИТТЯ'],
  ['one\ttwo\r\nthree\u00a0four', 'one two three four'],
  [' \n\t ', ''],
  // B-09: nobody sees these characters, so nobody could correct them.
  ['\u200b\u200b', ''],
  ['\u2800 \u3164', ''],
  ['\ufeffRo\u00adad\u200b \u200b works', 'Road works'],
  ['\u202eRoad\u2066', 'Road'],
])('AC-05 D-09: %j is saved as %j', (typed, saved) => {
  expect(normaliseText(typed)).toBe(saved);
});

test.each([
  ['name', 0, 'REQUIRED'],
  ['name', 1, 'TOO_SHORT'],
  ['name', 2, null],
  ['name', 80, null],
  ['name', 81, 'TOO_LONG'],
  ['examples', 0, 'REQUIRED'],
  ['examples', 1, 'TOO_SHORT'],
  ['examples', 2, null],
  ['examples', 200, null],
  ['examples', 201, 'TOO_LONG'],
] as const)('AC-05 D-09: %s of %i characters: %s', (kind, length, problem) => {
  expect(textProblem('Ї'.repeat(length), kind)).toBe(problem);
  // Two UTF-16 units each, and still one character.
  expect(textProblem('🌳'.repeat(length), kind)).toBe(problem);
});

test.each(['ab\u0000', 'ab\u0007c', 'ab\u007f', 'ab\u0085c', 'ab\ud83c'])(
  'AC-05 spec 4.5: %j is refused',
  (text) => {
    expect(textProblem(text, 'name')).toBe('INVALID');
  },
);

const others = [
  { name: { uk: 'Дорожнє покриття', en: 'Road surfacing' } },
  { name: { uk: 'Її двір', en: 'Yards' } },
];
test.each([
  ['дорожнє   ПОКРИТТЯ', 'Curbs', ['uk']],
  ['Бордюри', 'road SURFACING', ['en']],
  ['Дорожнє покриття', 'YARDS', ['uk', 'en']],
  // The same letters, written with two code points each.
  ['Її двір'.normalize('NFD'), 'Curbs', ['uk']],
  // Saved before invisible characters were removed, or typed with one.
  ['Дорожнє\u200b покриття', 'Curbs', ['uk']],
  // Compared only within one language.
  ['Road surfacing', 'Дорожнє покриття', []],
  ['Дорожнє покриття 2', 'Road', []],
])('AC-05 D-12: %s / %s is used in %j', (uk, en, languages) => {
  expect(reusedNames({ uk, en }, others)).toEqual(languages);
});
