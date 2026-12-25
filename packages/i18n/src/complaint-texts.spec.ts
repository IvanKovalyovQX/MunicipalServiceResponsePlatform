import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { resources } from './index.ts';

const spec = readFileSync(
  new URL('../../../docs/specs/stage1-complaints/spec.md', import.meta.url),
  'utf8',
);
const table = spec.slice(spec.indexOf('### 4.11'), spec.indexOf('Existing texts for close'));
const approved = table
  .split('\n')
  .filter((line) => line.startsWith('| ') && !line.startsWith('| Use '))
  .map((line) => line.slice(2, -2).split(' | '));

function texts(value: object): string[] {
  return Object.values(value).flatMap((child: unknown) =>
    typeof child === 'string' ? [child] : texts(child as object),
  );
}
const used = {
  en: [
    ...texts(resources.en.translation.complaint),
    ...texts(resources.en.translation.report),
    resources.en.translation.account.deleteText,
  ],
  uk: [
    ...texts(resources.uk.translation.complaint),
    ...texts(resources.uk.translation.report),
    resources.uk.translation.account.deleteText,
  ],
};

/** A cell holds one text, or several with "; " between them. */
const withoutTexts = (cell: string, known: readonly string[]) =>
  [...new Set(known)]
    .toSorted((a, b) => b.length - a.length)
    .reduce((rest, text) => rest.replaceAll(text, ''), cell)
    .replaceAll(/[;\s]/g, '');

test('stage1-complaints AC-73 AC-72 NFR-01: the interface has exactly the approved texts', () => {
  expect(approved.length).toBeGreaterThanOrEqual(50);
  for (const [use, en = '', uk = ''] of approved) {
    expect(withoutTexts(en, used.en), `${use} in English`).toBe('');
    expect(withoutTexts(uk, used.uk), `${use} in Ukrainian`).toBe('');
  }
  const cells = (column: 1 | 2) => approved.map((row) => row[column]).join('\n');
  expect(used.en.filter((text) => !cells(1).includes(text))).toEqual([]);
  expect(used.uk.filter((text) => !cells(2).includes(text))).toEqual([]);
});
