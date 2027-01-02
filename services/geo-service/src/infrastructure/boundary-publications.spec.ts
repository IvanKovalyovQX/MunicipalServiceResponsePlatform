import type pg from 'pg';
import { expect, test } from 'vitest';
import { PostgresBoundaryPublications } from './boundary-publications.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const wanted = { version: 4, base: 'ab', releaseId: 'release', newProblems: 2 };

function database(isKnown = true) {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = (text: string, given: unknown[] = []) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    statements.push(statement);
    values.push(given);
    const row = { cityId: CITY, id: null, borders: null };
    return Promise.resolve({
      ...{ rows: /FROM city c/.test(statement) ? [row] : [], rowCount: isKnown ? 1 : 0 },
    });
  };
  const connect = () => Promise.resolve({ query, release: () => undefined });
  const store = new PostgresBoundaryPublications({ connect, query } as unknown as pg.Pool);
  return { store, statements, values };
}

test('stage3-boundary-publish AC-03 AC-06 (statements only) ADM-11 G-4 G-11: the city first, then the jobs, and nothing is counted or drawn', async () => {
  const { store, statements, values } = database();
  const at = new Date(0);
  await store.confirming(CITY, (change) =>
    change.confirm({ id: 'borders-1', confirmedBy: 'staff-2', at, wanted }),
  );
  const order = [
    ...[/^BEGIN$/, /lock_timeout.*statement_timeout/],
    ...[/^SELECT 1 FROM city WHERE id = \$1 FOR UPDATE$/, /AS draft FROM city c/],
    ...[/pg_advisory_xact_lock\(hashtext\('map-update'\)\)/],
    /^SELECT 1 FROM osm_import\.map_update ORDER BY city_id FOR UPDATE$/,
    /^SELECT 1 FROM osm_import\.boundary_publication ORDER BY city_id FOR UPDATE$/,
    /AS borders, .* FROM city c/,
    /^DELETE FROM osm_import\.boundary_publication WHERE city_id = \$1$/,
    ...[/^INSERT INTO osm_import\.boundary_publication .* 'CONFIRMED'/, /^COMMIT$/],
  ];
  expect(statements).toHaveLength(order.length);
  for (const [index, pattern] of order.entries()) expect(statements[index]).toMatch(pattern);
  expect(values[9]).toEqual([CITY, 'borders-1', 4, 'ab', 'release', 2, 'staff-2', at]);
  expect(statements.join()).not.toMatch(/count\(|ST_(Intersection|SymDifference|Polygonize|Union)/);
});

test('stage3-boundary-publish AC-03 (statements only) ADM-11: an unknown city locks no job', async () => {
  const { store, statements } = database(false);
  expect(await store.confirming(CITY, () => Promise.resolve(true))).toBeNull();
  expect(statements.join()).not.toMatch(/map-update|INSERT/);
});
