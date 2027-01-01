import { readdirSync, readFileSync } from 'node:fs';
import { OVERDUE_THRESHOLD_RANGE } from '@msrp/contracts/overdue-threshold';
import { expect, test } from 'vitest';

const folder = new URL('../../drizzle/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');
const { entries } = JSON.parse(read('meta/_journal.json')) as {
  entries: { readonly when: number; readonly tag: string }[];
};

/** Drizzle skips a migration that is not later than the last applied one, without a word. */
test('stage2-overdue-threshold AC-01 (journal and text only) ANL-04: an existing database gets the column', () => {
  const files = readdirSync(folder).filter((name) => name.endsWith('.sql'));
  expect(entries.map(({ tag }) => `${tag}.sql`)).toEqual(files.toSorted());
  for (const [index, { when, tag }] of entries.entries()) {
    expect(when, tag).toBeGreaterThan(entries[index - 1]?.when ?? 0);
  }

  const { min, max } = OVERDUE_THRESHOLD_RANGE;
  const statement = read('0005_overdue_threshold.sql')
    .replaceAll(/^--.*$/gm, '')
    .replaceAll(/\s+/g, ' ')
    .trim();
  expect(statement).toBe(
    'ALTER TABLE unit ADD COLUMN overdue_threshold_percent integer NOT NULL DEFAULT 20 ' +
      'CONSTRAINT unit_overdue_threshold_percent_check ' +
      `CHECK (overdue_threshold_percent BETWEEN ${min} AND ${max});`,
  );
});

test('stage3-new-city-catalog AC-02 (text only) ADM-01: the mark is only added, and nothing forbids it beside a published city', () => {
  expect(entries.at(-1)?.tag).toBe('0006_awaits_opening');
  const statement = read('0006_awaits_opening.sql')
    .replaceAll(/^--.*$/gm, '')
    .trim();
  expect(statement).toBe(
    'ALTER TABLE city ADD COLUMN awaits_opening boolean NOT NULL DEFAULT false;',
  );
});
