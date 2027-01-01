import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { accountLocale, chooseLocale, startBrowserI18n, storedLocale } from './index.ts';

const KEY = 'msrp.locale';
let kept: Map<string, string>;
let page: { lang: string };
beforeEach(() => {
  kept = new Map();
  page = { lang: '' };
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  vi.stubGlobal('document', { documentElement: page });
});
afterEach(() => vi.unstubAllGlobals());

test('stage3-city-language AC-02 (storage only) NFR-01: only a choice is stored', () => {
  const i18n = startBrowserI18n();
  expect([i18n.language, page.lang]).toEqual(['uk', 'uk']);
  void i18n.changeLanguage('en');
  expect([i18n.language, page.lang]).toEqual(['en', 'en']);
  expect(kept.size).toBe(0);

  // Also the language that is shown already, and before anything is drawn again.
  const seen: unknown[] = [];
  i18n.on('languageChanged', () => seen.push(kept.get(KEY)));
  chooseLocale(i18n, 'en');
  chooseLocale(i18n, 'uk');
  expect(seen).toEqual(['en', 'uk']);
  expect([i18n.language, page.lang, storedLocale()]).toEqual(['uk', 'uk', 'uk']);
  // The next load starts with it.
  chooseLocale(i18n, 'en');
  expect(startBrowserI18n().language).toBe('en');
});

test.each(['de', 'UK', ''])(
  'stage3-city-language AC-02 (storage only) NFR-01: a stored %j is no choice',
  (value) => {
    kept.set(KEY, value);
    expect(storedLocale()).toBeUndefined();
    expect(startBrowserI18n().language).toBe('uk');
  },
);

test('stage3-city-language AC-03 (the rule only) NOT-08: an account gets the choice, else Ukrainian', () => {
  const i18n = startBrowserI18n();
  void i18n.changeLanguage('en');
  expect(accountLocale()).toBe('uk');
  chooseLocale(i18n, 'en');
  expect(accountLocale()).toBe('en');
  chooseLocale(i18n, 'uk');
  expect(accountLocale()).toBe('uk');
  vi.stubGlobal('localStorage', undefined);
  expect([storedLocale(), accountLocale()]).toEqual([undefined, 'uk']);
});
