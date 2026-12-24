/**
 * Brings addresses and queries to one form. The import stores the words of every object, and the
 * search looks for the words of the query among them, so both sides must use these functions.
 */
export interface SearchLimits {
  readonly minChars: number;
  readonly maxChars: number;
  readonly maxWords: number;
}
export const SEARCH_LIMITS: SearchLimits = { minChars: 3, maxChars: 150, maxWords: 20 };

const STREET_TYPES: Readonly<Record<string, readonly string[]>> = {
  street: ['вулиця', 'вул', 'vulytsia', 'vul', 'street', 'st'],
  avenue: ['проспект', 'просп', 'пр-т', 'prospekt', 'avenue', 'ave', 'av'],
  lane: ['провулок', 'пров', 'provulok', 'lane', 'ln'],
  boulevard: ['бульвар', 'бул', 'бульв', 'bulvar', 'boulevard', 'blvd'],
  square: ['площа', 'пл', 'ploshcha', 'square', 'sq'],
  embankment: ['набережна', 'наб', 'naberezhna', 'embankment'],
  highway: ['шосе', 'ш', 'shose', 'highway'],
  passage: ['проїзд', 'пр-д', 'proizd'],
  deadEnd: ['тупик', 'туп', 'tupyk'],
  descent: ['узвіз', 'uzviz'],
};
const IGNORED = new Set(['будинок', 'буд']);
/** The mark cannot occur in a word, so a type never matches the beginning of a name. */
const TYPE_MARK = '#';

const fold = (word: string) => word.replaceAll('ґ', 'г');
const TYPE_BY_WORD = new Map(
  Object.entries(STREET_TYPES).flatMap(([type, words]) =>
    words.map((word) => [fold(word), TYPE_MARK + type] as const),
  ),
);
const HYPHENATED_TYPES = [...TYPE_BY_WORD.keys()].filter((word) => word.includes('-'));

const LATIN_LOOKALIKES: Readonly<Record<string, string>> = {
  ...{ a: 'а', c: 'с', e: 'е', i: 'і', k: 'к', o: 'о', p: 'р', x: 'х', y: 'у', ï: 'ї' },
  ...{ A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', I: 'І', K: 'К', M: 'М', O: 'О', P: 'Р' },
  ...{ T: 'Т', X: 'Х', Y: 'У', Ï: 'Ї' },
};
const CYRILLIC = /\p{Script=Cyrillic}/u;
const APOSTROPHES = /['’ʼ‘′`]/g;

function cyrillicOnly(word: string): string {
  if (!CYRILLIC.test(word)) return word;
  return word.replace(/\p{Script=Latin}/gu, (letter) => LATIN_LOOKALIKES[letter] ?? letter);
}

/** Lower-case words without punctuation. A house number such as `7-В` is one word, `7в`. */
export function wordsOf(text: string): string[] {
  return text
    .normalize('NFC')
    .replace(APOSTROPHES, '')
    .replace(/[\p{L}\p{M}]+/gu, cyrillicOnly)
    .toLowerCase()
    .replaceAll('ґ', 'г')
    .split(/[^\p{L}\p{M}\p{N}/-]+/u)
    .flatMap((word) => {
      if (HYPHENATED_TYPES.includes(word)) return [word];
      return word.replace(/(\p{N})-(\p{L})(?!\p{L})/gu, '$1$2').split('-');
    })
    .map((word) => word.replace(/^\/+|\/+$/g, ''))
    .filter((word) => word !== '');
}

/** Everything an object can be found by: its words, and a mark for each kind of street. */
export function searchTerms(texts: readonly string[]): string[] {
  const words = texts.flatMap(wordsOf);
  return [...new Set(words.flatMap((word) => [word, TYPE_BY_WORD.get(word) ?? word]))].sort();
}

/** The same street written in another order or with other apostrophes has the same key. */
export const nameKey = (name: string): string =>
  wordsOf(name)
    .map((word) => TYPE_BY_WORD.get(word) ?? word)
    .sort()
    .join(' ');

/** Each house number in one word: `12 к. 2` is `12к2`. A building on a corner has two: `5/1;5`. */
export const houseNumberKeys = (numbers: string): string[] =>
  numbers
    .split(';')
    .map((number) => wordsOf(number).join(''))
    .filter((key) => key !== '');

/** The number that tells objects with the same title apart is shown, but it is not searched. */
const REPETITION = /\s*\((?:\d+ з \d+|\d+ of \d+)\)\s*$/i;

export type QueryProblem = 'TOO_SHORT' | 'TOO_LONG' | 'NOT_TEXT';
export type ParsedQuery =
  | { readonly problem: QueryProblem }
  | {
      readonly problem: null;
      /** Every one must begin some word of the object. */
      readonly prefixes: readonly string[];
      /** Every one must be a kind of street that the object has. */
      readonly types: readonly string[];
      /** What may be a complete house number. */
      readonly houseNumbers: readonly string[];
    };

// eslint-disable-next-line no-control-regex -- control characters are what this refuses
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function parseQuery(query: string, limits: SearchLimits = SEARCH_LIMITS): ParsedQuery {
  if (CONTROL.test(query)) return { problem: 'NOT_TEXT' };
  if ([...query].length > limits.maxChars) return { problem: 'TOO_LONG' };
  if (query.split(/\s+/).filter(Boolean).length > limits.maxWords) return { problem: 'TOO_LONG' };
  const words = wordsOf(query.replace(REPETITION, '')).filter((word) => !IGNORED.has(word));
  // `a-b-c-…` is one word before normalisation and many after it.
  if (words.length > limits.maxWords) return { problem: 'TOO_LONG' };

  const names = words.filter((word) => !TYPE_BY_WORD.has(word));
  const length = names.join('').replace(/[^\p{L}\p{N}]/gu, '').length;
  if (length < limits.minChars) return { problem: 'TOO_SHORT' };
  const joined = names.flatMap((_, i) => [2, 3].map((n) => names.slice(i, i + n).join('')));
  return {
    problem: null,
    prefixes: [...new Set(names)],
    types: [...new Set(words.flatMap((word) => TYPE_BY_WORD.get(word) ?? []))],
    houseNumbers: [...new Set([...names, ...joined])].filter((word) => /^\p{N}/u.test(word)),
  };
}

/** PostgreSQL text query. Words hold only letters, digits and `/`, so nothing can escape the quotes. */
export const toTextQuery = ({
  prefixes,
  types,
}: Pick<Extract<ParsedQuery, { problem: null }>, 'prefixes' | 'types'>): string =>
  [...prefixes.map((word) => `'${word}':*`), ...types.map((type) => `'${type}'`)].join(' & ');

const ALPHABET = 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюя';

/**
 * Text whose byte order is the order people expect: the Ukrainian alphabet, and numbers by value.
 * The database can then sort without a language-specific collation.
 */
export function sortKey(text: string): string {
  const letters = text
    .normalize('NFC')
    .replace(APOSTROPHES, '')
    .replace(/[\p{L}\p{M}]+/gu, cyrillicOnly)
    .toLowerCase();
  return letters
    .replace(/\d+/g, (number) => number.replace(/^0+(?=\d)/, '').padStart(8, '0'))
    .replace(/[^\p{L}\p{N}/]+/gu, ' ')
    .trim()
    .replace(/\p{Script=Cyrillic}/gu, (letter) => {
      const index = ALPHABET.indexOf(letter);
      return index === -1 ? letter : String.fromCodePoint(0x3400 + index);
    });
}
