import type pg from 'pg';
import { expect, test } from 'vitest';
import { PostgresCityStore } from './postgres-city-store.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const row = {
  ...{ id: CITY, name: { uk: 'А', en: 'A' }, timezone: 'Europe/Kyiv', enabled: false, version: 1 },
  ...{ defaultLanguage: 'uk', awaitsOpening: true, relationId: 5, districtLevel: 10 },
};
const source = { relationId: 5, districtLevel: 10 };

function database(hasMap = false) {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = (text: string, given: unknown[] = []) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    statements.push(statement);
    values.push(given);
    if (statement.includes('FROM city c')) return Promise.resolve({ rows: [{ id: null }] });
    return Promise.resolve({
      rows: [{ ...row, ...(statement.includes('"hasMap"') && { hasMap }) }],
    });
  };
  const client = { query, release: () => undefined };
  const pool = { query, connect: () => Promise.resolve(client) } as unknown as pg.Pool;
  /** Where each statement came, without the ones of the transaction itself. */
  const order = (...patterns: RegExp[]) => {
    const places = patterns.map((one) => statements.findIndex((it) => one.test(it)));
    expect(places).not.toContain(-1);
    expect(places).toEqual(places.toSorted((a, b) => a - b));
  };
  return { store: new PostgresCityStore(pool), statements, values, order };
}
const CITY_ADMIN = /pg_advisory_xact_lock\(hashtext\('city-admin'\)\)/;
const MAP_UPDATE = /pg_advisory_xact_lock\(hashtext\('map-update'\)\)/;
const OTHERS =
  /^SELECT name, osm_relation_id::float8 AS "relationId" FROM city WHERE \$1::uuid IS NULL OR id <> \$1$/;

test('stage3-new-city AC-04 AC-02 (statements only) ADM-01: a city is added under the lock of all changes', async () => {
  const { store, statements, values, order } = database();
  await store.adding(async (adding) => {
    await adding.others();
    await adding.add({ ...row, id: 'city-n', defaultLanguage: 'en', hasMap: false, source });
  });
  // Every other city is compared: no state is left out.
  order(/^BEGIN$/, CITY_ADMIN, OTHERS, /^INSERT INTO city/, /^COMMIT$/);
  const added = statements.findIndex((it) => it.startsWith('INSERT INTO city'));
  expect(statements[added]).toMatch(
    /VALUES \(\$1, \$2, \$3, 'DISABLED', \$4, \$5, true, \$6, \$7\)$/,
  );
  expect(values[added]).toEqual(['city-n', row.name, 'Europe/Kyiv', 1, 'en', 5, 10]);
});

test('stage3-new-city AC-05 AC-07 (statements only) ADM-01 G-1: the order of the locks and reads of a change', async () => {
  const { store, statements, values, order } = database(true);
  await store.inCity(CITY, async (change) => {
    expect(change.known).toEqual({
      ...{ id: CITY, name: row.name, timezone: 'Europe/Kyiv', enabled: false, version: 1 },
      ...{ defaultLanguage: 'uk', awaitsOpening: true, hasMap: true, source },
    });
    await change.others();
    // Nobody who changes only a name waits for the updates of maps.
    expect(statements.some((it) => MAP_UPDATE.test(it))).toBe(false);
    await change.mapUpdate();
    await change.dropMapUpdate();
    await change.save({ ...change.known, source: { relationId: 6, districtLevel: 9 }, version: 2 });
  });
  order(
    ...[/FROM city WHERE id = \$1 FOR UPDATE$/, /^SELECT EXISTS \(SELECT 1 FROM map_release/],
    ...[CITY_ADMIN, OTHERS, MAP_UPDATE, /^SELECT 1 FROM osm_import\.map_update .*FOR UPDATE$/],
    /^SELECT 1 FROM osm_import\.boundary_publication .*FOR UPDATE$/,
    ...[/FROM city c/, /^DELETE FROM osm_import\.map_update WHERE city_id = \$1$/, /^UPDATE city/],
  );
  // The map is not part of the statement that waits for the row: it would see what was before.
  expect(statements.find((it) => it.endsWith('FOR UPDATE'))).not.toContain('map_release');
  const saved = values[statements.findIndex((it) => it.startsWith('UPDATE city'))];
  expect(saved).toEqual([...[CITY, row.name, 'Europe/Kyiv', 'DISABLED', 2, 'uk', true, 6, 9]]);
});
