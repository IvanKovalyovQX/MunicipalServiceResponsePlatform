import type { LocalizedText } from '@msrp/contracts';

export type NameProblem = 'REQUIRED' | 'TOO_SHORT' | 'TOO_LONG' | 'INVALID';
export type Language = keyof LocalizedText;
export const LANGUAGES = ['uk', 'en'] as const satisfies readonly Language[];

/** In characters, not in UTF-16 units. The same as for the names in catalog-service. */
const MIN = 2;
const MAX = 80;

/** Control characters, and halves of a character, which the database cannot store. */
const FORBIDDEN = /[\p{Cc}\p{Cs}]/u;

/** Zero-width characters, direction marks, fillers and the like: nobody sees them in a name. */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u2800]/gu;

export const normaliseName = (text: string) =>
  text.replace(INVISIBLE, '').trim().replace(/\s+/gu, ' ');

/** What is wrong with a name that is already normalised. */
export function nameProblem(text: string): NameProblem | null {
  if (text === '') return 'REQUIRED';
  if (FORBIDDEN.test(text)) return 'INVALID';
  const length = Array.from(text).length;
  if (length < MIN) return 'TOO_SHORT';
  return length > MAX ? 'TOO_LONG' : null;
}

/** Letters that look the same can be written with one or with two code points. */
const toKey = (text: string) => normaliseName(text).normalize('NFC').toLowerCase();

/**
 * The languages in which another city has the same name (D-08). A language in which the name of the
 * city stays is left out (a new city has none): it may be in use twice already, and must not stand in the way of a change.
 */
export const reusedNames = (
  name: LocalizedText,
  others: readonly LocalizedText[],
  known: LocalizedText | null,
): Language[] =>
  LANGUAGES.filter((language) => {
    const key = toKey(name[language]);
    const isOwn = known !== null && key === toKey(known[language]);
    return !isOwn && others.some((other) => toKey(other[language]) === key);
  });
