import type pg from 'pg';
import { expect, test } from 'vitest';
import { PostgresDistrictFollowing } from './district-following.ts';
import { findEdited } from './edited-districts.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const EAST = 'aaaaaaaa-0000-4000-8000-000000000002';
const name = { uk: 'Схід', en: 'East' };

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
  const store = new PostgresDistrictFollowing({ connect, query } as unknown as pg.Pool);
  return { store, statements, values, query };
}

test('stage3-district-follow AC-01 AC-03 AC-04 AC-10 (statements only) ADM-04 ADM-10 G-2 G-5 G-9: the city first, then the jobs, and three rows are written', async () => {
  const { store, statements, values } = database();
  const at = new Date(0);
  const state = { districtId: EAST, name, manuallyEditedAt: at };
  const [before, after] = [
    { ...state, followRequestedAt: null },
    { ...state, followRequestedAt: at },
  ];
  await store.following(CITY, EAST, (following) => {
    expect(following.facts).toBeNull();
    return following.save({
      ...{ action: 'DISTRICT_FOLLOW_REQUESTED', before, after, actorId: 'staff-1', at },
    });
  });
  const order = [
    ...[/^BEGIN$/, /lock_timeout.*statement_timeout/],
    ...[/^SELECT 1 FROM city WHERE id = \$1 FOR UPDATE$/],
    ...[/pg_advisory_xact_lock\(hashtext\('map-update'\)\)/],
    /^SELECT 1 FROM osm_import\.map_update ORDER BY city_id FOR UPDATE$/,
    /^SELECT 1 FROM osm_import\.boundary_publication ORDER BY city_id FOR UPDATE$/,
    /AS borders, .* FROM city c/,
    /FROM district d WHERE d\.city_id = \$1 AND d\.id = \$2 AND d\.status = 'ACTIVE' FOR UPDATE OF d$/,
    /^UPDATE district SET follow_requested_at = \$2, version = version \+ 1 WHERE id = \$1$/,
    /^UPDATE osm_import\.map_update SET data_version = NULL WHERE city_id = \$1 AND state = 'READY'$/,
    ...[/^INSERT INTO geo_audit_log .*'CITY'/, /^COMMIT$/],
  ];
  expect(statements).toHaveLength(order.length);
  for (const [index, pattern] of order.entries()) expect(statements[index]).toMatch(pattern);
  expect(values[8]).toEqual([EAST, at]);
  expect(values[10]?.slice(1)).toEqual([
    ...['staff-1', CITY, 'DISTRICT_FOLLOW_REQUESTED', before, after, at],
  ]);
});

test('stage3-district-follow AC-03 (statements only) ADM-04: an unknown city locks no job', async () => {
  const { store, statements } = database(false);
  expect(await store.following(CITY, EAST, () => Promise.resolve(true))).toBeNull();
  expect(statements.join()).not.toMatch(/map-update|UPDATE district|INSERT/);
});

test('stage3-district-follow AC-09 (statement only) ADM-02 D-02 G-1: neighbours are edited, do not wait and are close', async () => {
  const { query, statements, values } = database();
  await findEdited({ query } as unknown as pg.ClientBase, CITY);
  const [sql] = statements;
  expect(sql).toMatch(/ST_DWithin\(n\.boundary::geography, d\.boundary::geography, 100\)/);
  expect(sql).toMatch(
    /n\.status = 'ACTIVE' AND n\.manually_edited_at IS NOT NULL AND NOT COALESCE/,
  );
  expect(sql).toContain('d.osm_id IS NOT NULL AND c.osm_relation_id IS NOT NULL AS "canFollow"');
  expect(values[0]).toEqual([CITY]);
});
