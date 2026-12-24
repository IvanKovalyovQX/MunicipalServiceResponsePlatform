import { expect, test } from 'vitest';
import { createI18n, LOCALES, resources, toLocale } from './index.ts';

function entries(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'string'
      ? [[prefix + key, child] as [string, string]]
      : entries(child as object, `${prefix}${key}.`),
  );
}

test.each(LOCALES)('NFR-01: every text exists in %s', (locale) => {
  const translated = entries(resources[locale]);
  expect(translated.map(([key]) => key)).toEqual(entries(resources.uk).map(([key]) => key));
  expect(translated.filter(([, text]) => text.trim() === '')).toEqual([]);
});

test('NFR-01: Ukrainian is the default language', () => {
  expect(toLocale(null)).toBe('uk');
  expect(toLocale('de')).toBe('uk');
  expect(toLocale('en')).toBe('en');
});

test('translates synchronously, so the first render has text', () => {
  expect(createI18n('en').t('state.retry')).toBe('Try again');
});
