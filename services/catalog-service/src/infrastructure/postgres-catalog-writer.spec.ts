import type pg from 'pg';
import { expect, test } from 'vitest';
import type { CatalogWriter } from '../application/catalog.ts';
import { PostgresWriterLock } from './postgres-catalog-writer.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const NOW = new Date('2027-01-01T10:00:00Z');
const districts = [
  { id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11', name: { uk: 'Район', en: 'District' } },
];

/** What the writer sends. `failsAt` refuses one statement. */
async function sent(work: (writer: CatalogWriter) => Promise<void>, failsAt?: RegExp) {
  const statements: { readonly text: string; readonly values: unknown[] }[] = [];
  const query = (text: string, values: unknown[] = []) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    if (statement.includes('advisory')) return Promise.resolve({ rows: [{ locked: true }] });
    statements.push({ text: statement, values });
    if (failsAt?.test(statement)) return Promise.reject(new Error('refused'));
    return Promise.resolve({ rows: [], rowCount: 0 });
  };
  const client = { query, release: () => undefined };
  const pool = { connect: () => Promise.resolve(client) } as unknown as pg.Pool;
  const ended = await new PostgresWriterLock(pool).exclusively(work).then(
    () => 'done',
    () => 'refused',
  );
  return { ended, statements, texts: statements.map(({ text }) => text) };
}
const FILL = [
  /^INSERT INTO district AS known/,
  /^UPDATE district SET active = false/,
  /^UPDATE city SET initial_data_at/,
  /^SELECT p\.id AS department_id/,
  /^WITH fresh AS/,
];
function expectOrder(texts: readonly string[], patterns: readonly RegExp[]) {
  expect(texts).toHaveLength(patterns.length);
  for (const [index, pattern] of patterns.entries()) expect(texts[index]).toMatch(pattern);
}

test('stage3-new-city-catalog AC-05 (statements only) ADM-01 D-05: a city is published and loses its mark at one moment, with its districts', async () => {
  const { texts } = await sent((writer) => writer.applyCity(CITY, districts, NOW));
  const publish =
    /^UPDATE city SET published = true, awaits_opening = false, synced_at = .+ WHERE id = \$1 AND \(NOT published OR awaits_opening OR synced_at IS NULL\)$/;
  expectOrder(texts, [/^BEGIN$/, publish, ...FILL, /^COMMIT$/]);
  const failed = await sent((writer) => writer.applyCity(CITY, districts, NOW), /^WITH fresh/);
  expect(failed.ended).toBe('refused');
  expect(failed.texts.at(-1)).toBe('ROLLBACK');
  expect(failed.texts).not.toContain('COMMIT');
});

test('stage3-new-city-catalog AC-05 AC-09 (statements only) ADM-01 D-05: the public list alone does not publish a city that waits', async () => {
  const { texts, statements } = await sent((writer) => writer.applyCityList([CITY]));
  expect(texts).toEqual([
    'BEGIN',
    'INSERT INTO city (id, published) SELECT id, true FROM unnest($1::uuid[]) AS id ON CONFLICT (id) DO NOTHING',
    'UPDATE city SET published = false WHERE published AND id <> ALL($1::uuid[])',
    'COMMIT',
  ]);
  expect(statements.slice(1, 3).map(({ values }) => values)).toEqual([[[CITY]], [[CITY]]]);
});

test('stage3-new-city-catalog AC-02 AC-08 (statements only) ADM-01 ADM-06 D-02: a city that waits is filled as an open one, all or nothing, and is not published', async () => {
  const work = (writer: CatalogWriter) => writer.applyPreparedCity({ id: CITY, districts }, NOW);
  const { texts, statements } = await sent(work);
  expectOrder(texts, [
    ...[
      /^BEGIN$/,
      /^INSERT INTO city .+ VALUES \(\$1, false, true, \$2\) ON CONFLICT \(id\) DO NOTHING$/,
    ],
    // An unchanged row is not touched: a change of an admin never waits for it.
    /^UPDATE city SET awaits_opening = true, .+ WHERE id = \$1 AND \(NOT awaits_opening OR synced_at IS NULL\)$/,
    ...[...FILL, /^COMMIT$/],
  ]);
  expect(statements[3]?.values).toEqual([
    ...[CITY, [districts[0]?.id], [JSON.stringify(districts[0]?.name)]],
  ]);
  expect(texts.join()).not.toContain('published = true');
  const failed = await sent(work, /^SELECT p\.id/);
  expect([failed.ended, failed.texts.at(-1)]).toEqual(['refused', 'ROLLBACK']);
});

test('stage3-new-city-catalog AC-07 (statement only) ADM-01: a mark is cleared only from a city that is on neither list', async () => {
  const { texts, statements } = await sent((writer) => writer.keepPrepared([CITY]));
  expectOrder(texts, [
    /^BEGIN$/,
    /^UPDATE city SET awaits_opening = false WHERE awaits_opening AND id <> ALL\(\$1::uuid\[\]\)$/,
    /^COMMIT$/,
  ]);
  expect(statements[1]?.values).toEqual([[CITY]]);
});
