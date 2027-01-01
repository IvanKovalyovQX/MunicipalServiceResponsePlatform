import type { Locale, StaffRole } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { articlesFor, type HelpArticle } from './articles.ts';
import { isQuery, searchArticles } from './search.ts';

const search = (locale: Locale, role: StaffRole, query: string) =>
  searchArticles(articlesFor(locale, role), query).map(({ slug }) => slug);
const article = (title: string, text: string) =>
  ({ slug: 'routes', title, text, roles: [], see: [], blocks: [] }) satisfies HelpArticle;
const titles = (articles: HelpArticle[], query: string) =>
  searchArticles(articles, query).map(({ title }) => title);

test.each([
  ['uk', 'EXECUTOR', 'камер', ['complaints-executor']],
  ['uk', 'EXECUTOR', '  КАМЕР ', ['complaints-executor']],
  ['uk', 'EXECUTOR', "ім'я", ['staff-access']],
  ['uk', 'EXECUTOR', 'доступ', ['staff-access', 'complaints-executor']],
  ['uk', 'EXECUTOR', 'доступ камер', ['complaints-executor']],
  ['en', 'EXECUTOR', 'camera', ['complaints-executor']],
  ['uk', 'PORTAL_ADMIN', 'модерац', ['complaints-portal-admin']],
] as const)(
  'stage1-help-portal AC-05 DOC-03: in %s %s finds with "%s" %j',
  (locale, role, query, slugs) => {
    expect(search(locale, role, query)).toEqual(slugs);
  },
);

test('stage1-help-admin AC-05 DOC-03: the examples in the panel', () => {
  const admin = (locale: Locale, query: string) => search(locale, 'PLATFORM_ADMIN', query);
  expect(admin('uk', 'набір тексту')).toEqual(['panel-first-steps']);
  expect(admin('en', 'typing in a form')).toEqual(['panel-first-steps']);
  expect(admin('en', 'panel')[0]).toBe('panel-first-steps');
  expect(admin('en', 'panel').length).toBeGreaterThan(1);
  expect(admin('uk', 'zzz')).toEqual([]);
});

test('stage1-help-portal AC-06 D-03: articles of other roles are never found', () => {
  expect(search('uk', 'PORTAL_ADMIN', 'модерац')).not.toEqual([]);
  expect(search('uk', 'EXECUTOR', 'модерац')).toEqual([]);
  expect(search('uk', 'EXECUTOR', 'zzz')).toEqual([]);
});

test('stage1-help-portal AC-05: every part must be there, in any place, also inside a word', () => {
  const list = [article('One', 'a green lamppost'), article('Two', 'a lamp')];
  expect(titles(list, 'amppo')).toEqual(['One']);
  expect(titles(list, 'lamp green')).toEqual(['One']);
  expect(titles(list, 'lamp')).toEqual(['One', 'Two']);
  expect(titles(list, 'lamp red')).toEqual([]);
});

test('stage1-help-portal AC-05 D-05: titles come first, then the given order', () => {
  const list = [
    ...[article('One', 'road repair'), article('Two', 'road repair')],
    ...[article('Road repair', ''), article('Repair', 'road')],
  ];
  expect(titles(list, 'repair road')).toEqual(['Road repair', 'One', 'Two', 'Repair']);
});

test('stage1-help-portal AC-05 D-05: apostrophes are one, and so are letters written in two ways', () => {
  const marks = ['’', "'", 'ʼ', '‘', '′'];
  for (const written of marks) {
    for (const typed of marks) {
      expect(titles([article('One', `Ім${written}я`)], `ім${typed}я`)).toEqual(['One']);
    }
  }
  const text = 'Район і під’їзд';
  for (const form of ['NFC', 'NFD'] as const) {
    expect(titles([article('One', text.normalize(form))], 'район')).toEqual(['One']);
    expect(titles([article('One', text)], 'РАЙОН під’їзд'.normalize(form))).toEqual(['One']);
  }
  // Other letters stay different.
  expect(titles([article('One', text)], 'раион')).toEqual([]);
});

test('stage1-help-portal AC-05 D-05: only what is seen is searched, also across bold words', () => {
  expect(search('uk', 'EXECUTOR', 'натисніть Подати запит')).toContain('staff-access');
  const { text } = articlesFor('uk', 'EXECUTOR').find(({ slug }) => slug === 'staff-access')!;
  expect(text).toContain('натисніть Подати запит на доступ');
  for (const query of ['roles', '**', '|', '---', 'slug:']) {
    expect(search('uk', 'PLATFORM_ADMIN', query)).toEqual([]);
  }
});

test('stage1-help-portal AC-06: nothing or white space is no query and leaves the whole list', () => {
  for (const query of ['', '   ', '\t\u00a0']) {
    expect(isQuery(query)).toBe(false);
    expect(search('uk', 'EXECUTOR', query)).toEqual(['complaints-executor', 'staff-access']);
  }
  expect(isQuery(' a ')).toBe(true);
});

test.each([
  ['en', 'threshold'],
  ['en', 'XLSX'],
  ['uk', 'поріг'],
  ['uk', 'XLSX'],
] as const)(
  'stage2-help-statistics AC-02 DOC-03: in %s a controller finds the article with "%s"',
  (locale, query) => {
    // stage3-new-city-staff 4.11: the article for all staff names the thresholds of a city that is
    // not open yet, after the article that explains them.
    const named = query === 'threshold' ? ['staff-access'] : [];
    expect(search(locale, 'CONTROLLER', query)).toEqual(['statistics', ...named]);
    expect(search(locale, 'EXECUTOR', query)).toEqual(named);
  },
);
