import { expect, test } from 'vitest';
import { languageFor, type TakenLanguages } from './city-language.ts';

const city = (defaultLanguage?: 'uk' | 'en') => ({ id: 'beta', defaultLanguage });

test('stage3-city-language AC-04 AC-02 (the rule only) NFR-01: the default of a city is taken once, and a choice wins', () => {
  const taken: TakenLanguages = new Map();
  expect(languageFor(undefined, undefined, taken)).toBeUndefined();
  expect(languageFor(undefined, 'en', taken)).toBeUndefined();
  // An older service does not say it.
  expect(languageFor(city(), undefined, taken)).toBeUndefined();
  expect(languageFor(city(), 'en', taken)).toBe('en');
  expect(taken.size).toBe(0);

  expect(languageFor(city('en'), undefined, taken)).toBe('en');
  expect(languageFor(city('uk'), undefined, taken)).toBe('en');
  expect(languageFor(city('uk'), 'uk', taken)).toBe('uk');
  expect(languageFor({ id: 'alpha', defaultLanguage: 'uk' }, undefined, taken)).toBe('uk');
  // The application was loaded again.
  expect(languageFor(city('uk'), undefined, new Map())).toBe('uk');
});
