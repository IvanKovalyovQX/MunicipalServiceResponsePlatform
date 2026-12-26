import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { resources, type Locale } from './index.ts';

/** The table of approved texts between two marks of a specification: use, English, Ukrainian. */
function approvedTexts(slug: string, start: string, end: string): string[][] {
  const url = new URL(`../../../docs/specs/${slug}/spec.md`, import.meta.url);
  const spec = readFileSync(url, 'utf8');
  return spec
    .slice(spec.indexOf(start), spec.indexOf(end, spec.indexOf(start)))
    .split('\n')
    .filter((line) => line.startsWith('| ') && !line.startsWith('| Use '))
    .map((line) => line.slice(2, -2).split(' | '));
}

function texts(value: object): string[] {
  return Object.values(value).flatMap((child: unknown) =>
    typeof child === 'string' ? [child] : texts(child as object),
  );
}

/** A cell holds one text, or several with "; " between them. */
const withoutTexts = (cell: string, known: readonly string[]) =>
  [...new Set(known)]
    .toSorted((a, b) => b.length - a.length)
    .reduce((rest, text) => rest.replaceAll(text, ''), cell)
    .replaceAll(/[;\s]/g, '');

type Translation = (typeof resources)[Locale]['translation'];

test.each([
  {
    name: 'stage1-complaints AC-73 AC-72 NFR-01',
    rows: approvedTexts('stage1-complaints', '### 4.11', 'Existing texts for close'),
    atLeast: 50,
    used: ({ complaint, report, account }: Translation) => [
      ...texts(complaint),
      ...texts(report),
      account.deleteText,
    ],
  },
  {
    name: 'stage1-queue AC-NFR-06 NFR-01',
    rows: approvedTexts('stage1-queue', '### 4.10', '## 5.'),
    atLeast: 25,
    used: ({ queue }: Translation) => texts(queue),
  },
  {
    name: 'stage1-moderation AC-NFR-06 NFR-01',
    rows: approvedTexts('stage1-moderation', '### 4.10', '## 5.'),
    atLeast: 20,
    used: ({ moderation, reopening, visibility }: Translation) =>
      texts({ moderation, reopening, visibility }),
  },
  {
    name: 'stage1-admin-categories AC-NFR-01 NFR-01',
    // There the Ukrainian text comes first.
    rows: approvedTexts('stage1-admin-categories', '### 4.4', 'On "Changed meanwhile"').map(
      ([use = '', ukrainian = '', english = '']) => [use, english, ukrainian],
    ),
    atLeast: 35,
    used: ({ admin }: Translation) => texts({ ...admin, departments: {} }),
  },
  {
    name: 'stage1-admin-departments AC-NFR-01 NFR-01',
    rows: approvedTexts('stage1-admin-departments', '### 4.4', '### 4.5').map(
      ([use = '', ukrainian = '', english = '']) => [use, english, ukrainian],
    ),
    atLeast: 18,
    used: ({ admin }: Translation) => texts(admin.departments),
  },
])('$name: the interface has exactly the approved texts', ({ rows, atLeast, used }) => {
  const en = used(resources.en.translation);
  const uk = used(resources.uk.translation);
  expect(rows.length).toBeGreaterThanOrEqual(atLeast);
  for (const [use, english = '', ukrainian = ''] of rows) {
    expect(withoutTexts(english, en), `${use} in English`).toBe('');
    expect(withoutTexts(ukrainian, uk), `${use} in Ukrainian`).toBe('');
  }
  const cells = (column: 1 | 2) => rows.map((row) => row[column]).join('\n');
  expect(en.filter((text) => !cells(1).includes(text))).toEqual([]);
  expect(uk.filter((text) => !cells(2).includes(text))).toEqual([]);
});
