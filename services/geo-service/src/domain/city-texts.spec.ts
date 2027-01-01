import { expect, test } from 'vitest';
import { nameProblem, normaliseName, reusedNames } from './city-texts.ts';

test.each([
  ['  Нове   місто ', 'Нове місто'],
  ['one\ttwo\r\nthree\u00a0four', 'one two three four'],
  [' \n\t ', ''],
  ['\u200b\u2800 \u3164', ''],
  ['\ufeffNew\u00ad \u200b Town\u2066', 'New Town'],
])('stage3-cities AC-03 (rules only) ADM-01 D-08: %j is saved as %j', (typed, saved) => {
  expect(normaliseName(typed)).toBe(saved);
});

test.each([
  [0, 'REQUIRED'],
  [1, 'TOO_SHORT'],
  [2, null],
  [80, null],
  [81, 'TOO_LONG'],
] as const)('stage3-cities AC-03 (rules only) D-08: %i characters: %s', (length, problem) => {
  expect(nameProblem('Ї'.repeat(length))).toBe(problem);
  // Two UTF-16 units each, and still one character.
  expect(nameProblem('🌳'.repeat(length))).toBe(problem);
});

test.each(['Мі\u0007сто', 'ab\u0000', 'ab\u007f', 'ab\ud83c'])(
  'stage3-cities AC-03 (rules only) D-08: %j is refused',
  (text) => {
    expect(nameProblem(text)).toBe('INVALID');
  },
);

const known = { uk: 'Старе', en: 'Old Town' };
const others = [
  { uk: 'Бета', en: 'Beta' },
  { uk: 'Її місто', en: 'Gamma' },
];
test.each([
  ['Старе', 'beta', ['en']],
  ['БЕТА', 'Old Town', ['uk']],
  ['бета', 'BETA', ['uk', 'en']],
  // The same letters, written with two code points each.
  ['Її місто'.normalize('NFD'), 'New', ['uk']],
  // Compared only within one language.
  ['Beta', 'Бета', []],
  ['Бета 2', 'Bet', []],
])('stage3-cities AC-03 (rules only) D-08: %s / %s is used in %j', (uk, en, languages) => {
  expect(reusedNames({ uk, en }, others, known)).toEqual(languages);
});

test('stage3-cities AC-03 (rules only) O-12: a name that stays is not in the way, also when two cities have it', () => {
  const twin = { uk: 'Бета', en: 'Old Town' };
  expect(reusedNames(twin, others, twin)).toEqual([]);
  expect(reusedNames({ ...twin, en: 'Gamma' }, others, twin)).toEqual(['en']);
});
