import type { LocalizedText } from '@msrp/contracts';

export type TextProblem = 'REQUIRED' | 'TOO_SHORT' | 'TOO_LONG' | 'INVALID';
type Language = keyof LocalizedText;
export const LANGUAGES = ['uk', 'en'] as const satisfies readonly Language[];

/** In characters, not in UTF-16 units (D-09). */
export const TEXT_LIMITS = { name: { min: 2, max: 80 }, examples: { min: 2, max: 200 } } as const;

/** Control characters, and halves of a character, which the database cannot store. */
const FORBIDDEN = /[\p{Cc}\p{Cs}]/u;

/** Zero-width characters, direction marks, fillers and the like: nobody sees them in a name. */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u2800]/gu;

export const normaliseText = (text: string) =>
  text.replace(INVISIBLE, '').trim().replace(/\s+/gu, ' ');

/** What is wrong with a text that is already normalised. */
export function textProblem(text: string, kind: keyof typeof TEXT_LIMITS): TextProblem | null {
  if (text === '') return 'REQUIRED';
  if (FORBIDDEN.test(text)) return 'INVALID';
  const { min, max } = TEXT_LIMITS[kind];
  const length = Array.from(text).length;
  if (length < min) return 'TOO_SHORT';
  return length > max ? 'TOO_LONG' : null;
}

/** Letters that look the same can be written with one or with two code points. */
const toKey = (text: string) => normaliseText(text).normalize('NFC').toLowerCase();

/** The languages in which one of the other names is the same (D-12). */
export const reusedNames = (name: LocalizedText, others: readonly LocalizedText[]): Language[] =>
  LANGUAGES.filter((language) =>
    others.some((other) => toKey(other[language]) === toKey(name[language])),
  );
