import { expect, test } from 'vitest';
import {
  houseNumberKeys,
  nameKey,
  parseQuery,
  searchTerms,
  sortKey,
  toTextQuery,
  wordsOf,
} from './search-text.ts';

function parsed(query: string) {
  const result = parseQuery(query);
  if (result.problem !== null) throw new Error(result.problem);
  return result;
}
const isFound = (query: string, ...texts: string[]) => {
  const terms = searchTerms(texts);
  const { prefixes, types } = parsed(query);
  return (
    prefixes.every((prefix) => terms.some((term) => term.startsWith(prefix))) &&
    types.every((type) => terms.includes(type))
  );
};

test.each([
  ['letter case', 'ЦЕНТРАЛЬНА', 'центральна'],
  ['straight apostrophe', "Мар'яна", 'Мар’яна'],
  ['letter apostrophe', 'Марʼяна', 'Мар’яна'],
  ['no apostrophe', 'маряна', 'Мар’яна'],
  ['ґ and г', 'Гудзя', 'Ґудзя'],
  ['house number with a hyphen', '7-В', '7в'],
  ['quotes and dots', '«Маяк».', 'маяк'],
])('AC-22, AC-23, AC-24: %s', (_name, one, other) => {
  expect(wordsOf(one)).toEqual(wordsOf(other));
});

test.each(['Безiменний проїзд', 'Лаборaторна', 'Cквер', 'станцiя'])(
  'AC-26: Latin letters inside the Cyrillic word %s are Cyrillic',
  (name) => {
    expect(wordsOf(name).join('')).toMatch(/^\p{Script=Cyrillic}+$/u);
  },
);

test('AC-26: a Cyrillic query finds an address with a Latin letter', () => {
  expect(isFound('Безіменний проїзд 1', 'Безiменний проїзд, 1')).toBe(true);
});

test('Latin words stay Latin', () => {
  expect(wordsOf('Tsentralna Street, 7-V')).toEqual(['tsentralna', 'street', '7v']);
});

test.each([
  'центральна 4',
  '4 Центральна вулиця',
  'ВУЛ. ЦЕНТРАЛЬНА 4',
  'вул Центр 4',
  'Tsentralna st 4',
  'вулиця Центральна, буд. 4',
])('AC-22: "%s" finds the house', (query) => {
  expect(isFound(query, 'вулиця Центральна, 4', 'Tsentralna Street, 4')).toBe(true);
});

test.each(['Ценральна', 'проспект Центральна', 'центральна 5'])(
  'AC-25: "%s" does not find it',
  (query) => {
    expect(isFound(query, 'вулиця Центральна, 4', 'Tsentralna Street, 4')).toBe(false);
  },
);

test('a street type matches only as a whole word of its group', () => {
  expect(isFound('st centr', 'Stadium Centre')).toBe(false);
  expect(isFound('пр-т Миру', 'проспект Миру')).toBe(true);
});

test.each(['це', 'вул', 'вулиця', ' ', '', 'a&b', '%%%', '___', "''", '// / /'])(
  'AC-31, AC-NFR-08: "%s" is too short',
  (query) => {
    expect(parseQuery(query)).toEqual({ problem: 'TOO_SHORT' });
  },
);

test('AC-31: three letters are enough', () => {
  expect(parsed('цен').prefixes).toEqual(['цен']);
});

test('AC-NFR-07: limits are included', () => {
  expect(parseQuery('ц'.repeat(150)).problem).toBeNull();
  expect(parseQuery('ц'.repeat(151)).problem).toBe('TOO_LONG');
  const words = (count: number) => Array.from({ length: count }, (_, i) => `слово${i}`);
  expect(parseQuery(words(20).join(' ')).problem).toBeNull();
  expect(parseQuery(words(21).join(' ')).problem).toBe('TOO_LONG');
  expect(parseQuery('а-'.repeat(30)).problem).toBe('TOO_LONG');
  expect(parseQuery('цен\u0000').problem).toBe('NOT_TEXT');
});

test('AC-NFR-05: a title is found as it is shown, with its repetition number', () => {
  expect(parsed('вулиця Центральна, 2 (1 з 2)').prefixes).toEqual(['центральна', '2']);
  expect(parsed('Tsentralna Street, 2 (1 of 2)').prefixes).toEqual(['tsentralna', '2']);
  const label = 'Будівля без адреси (поруч: вулиця Центральна, 6)';
  expect(isFound(`${label} (2 з 3)`, label)).toBe(true);
});

test.each(["a&b!(c):*'", "'; DROP TABLE geo_object; --", '<img src=x onerror=alert(1)>', '\\:*|'])(
  'AC-NFR-08: "%s" gives only quoted words',
  (query) => {
    const result = parseQuery(`${query} abc`);
    if (result.problem !== null) throw new Error(result.problem);
    expect(toTextQuery(result)).toMatch(/^'[\p{L}\p{N}/#]+'(:\*)?( & '[\p{L}\p{N}/#]+'(:\*)?)*$/u);
  },
);

test('AC-28: a house number is recognised in every form', () => {
  expect(parsed('садова 7-В').houseNumbers).toContain(houseNumberKeys('7 в')[0]);
  expect(parsed('садова 12 к 2').houseNumbers).toContain(houseNumberKeys('12 к. 2')[0]);
  expect(parsed('центральна 12/2').houseNumbers).toEqual(['12/2']);
});

test.each([
  ['5/1;5', ['5/1', '5']],
  ['2-А; 2', ['2а', '2']],
  ['12, к3', ['12к3']],
  [' ; ', []],
])('AC-28: the house numbers in "%s" are %j', (number, keys) => {
  expect(houseNumberKeys(number)).toEqual(keys);
});

test('the same street in another word order has the same key', () => {
  expect(nameKey('Центральна вулиця')).toBe(nameKey('вул. Центральна'));
  expect(nameKey('провулок Тихий')).not.toBe(nameKey('вулиця Тихий'));
});

test('AC-27: numbers are ordered by value and letters by the Ukrainian alphabet', () => {
  const bytes = (a: string, b: string) =>
    Buffer.compare(Buffer.from(sortKey(a)), Buffer.from(sortKey(b)));
  const sorted = [
    'вулиця Б, 10',
    'вулиця Б, 2',
    'вулиця Ґ, 1',
    'вулиця Г, 1',
    'вулиця Б, 7-В',
    'вулиця Б, 12/2',
    'Їжа',
    'Йод',
    'Іва',
  ];
  expect(sorted.toSorted(bytes)).toEqual([
    'вулиця Б, 2',
    'вулиця Б, 7-В',
    'вулиця Б, 10',
    'вулиця Б, 12/2',
    'вулиця Г, 1',
    'вулиця Ґ, 1',
    'Іва',
    'Їжа',
    'Йод',
  ]);
});
