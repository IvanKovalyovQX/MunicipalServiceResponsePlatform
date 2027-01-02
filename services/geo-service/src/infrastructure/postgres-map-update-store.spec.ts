import type pg from 'pg';
import { expect, test } from 'vitest';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import { PostgresMapUpdateStore } from './postgres-map-update-store.ts';

const [CITY, OTHER] = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
];
const name = (text: string) => ({ uk: text, en: text });
const city = {
  ...{ cityId: CITY, cityName: name('Here'), enabled: true, hasSource: true, mapPublishedAt: null },
  ...{ newestReleaseId: 'release', isStaged: true, seenAt: null, mapDataVersion: null },
};
const update = (cityId: string, state: string) => ({
  ...{ id: `update of ${cityId}`, ofCity: cityId, ofCityName: name('Its city'), state },
  ...{ startedAt: new Date(0), startedBy: 'admin', report: null },
});

/** A database that only answers, and keeps what it was asked. */
function database(rows: readonly object[]) {
  const asked: string[] = [];
  const query = (text: string) => {
    asked.push(text.replace(/\s+/g, ' ').trim());
    return Promise.resolve({ rows: text.includes('FROM city c') ? rows : [], rowCount: 1 });
  };
  const client = { query, release: () => undefined, on: () => client, off: () => client };
  const pool = { query, connect: () => Promise.resolve(client) } as unknown as pg.Pool;
  return { asked, store: new PostgresMapUpdateStore(pool) };
}

test('stage3-map-prepare AC-07 AC-10 (one statement only) ADM-01: the state, its facts and the running update are read at one moment', async () => {
  const { asked, store } = database([
    { ...city, ...update(CITY, 'READY') },
    { ...city, ...update(OTHER, 'PREPARING') },
  ]);
  const found = await store.read(CITY);
  // A job can end between two statements, and its new report would meet old facts.
  expect(asked).toHaveLength(1);
  expect(found?.city).toMatchObject({ id: CITY, name: name('Here') });
  expect(found?.facts).toMatchObject({ isStaged: true, newestReleaseId: 'release' });
  expect(found?.update).toMatchObject({ id: `update of ${CITY}`, state: 'READY' });
  expect(found?.running).toMatchObject({ cityId: OTHER, cityName: name('Its city') });
});

test('stage3-map-prepare AC-02 (what is found only) ADM-01: no update, an own one that runs, and an unknown city', async () => {
  const none = await database([{ ...city, id: null, ofCity: null, state: null }]).store.read(CITY);
  expect([none?.update, none?.running]).toEqual([null, null]);
  const own = await database([{ ...city, ...update(CITY, 'QUEUED') }]).store.read(CITY);
  expect(own?.update?.id).toBe(`update of ${CITY}`);
  expect(own?.running).toMatchObject({ id: `update of ${CITY}`, cityId: CITY });
  expect(await database([]).store.read(CITY)).toBeNull();
});

test('stage3-map-prepare AC-02 AC-06 (order of statements only) ADM-01: a start and a cancel hold the updates before they look', async () => {
  const { asked, store } = database([{ ...city, ...update(CITY, 'PREPARING') }]);
  await store.inCity(CITY, (change) => change.cancel(`update of ${CITY}`, new Date(0)));
  const at = (pattern: RegExp) => asked.findIndex((it) => pattern.test(it));
  const [turn, held, read, change] = [
    at(/pg_advisory_xact_lock/),
    at(/FROM osm_import\.map_update .*FOR UPDATE$/),
    at(/FROM city c/),
    at(/SET state = 'CANCELLED'/),
  ];
  expect(turn).toBeGreaterThan(-1);
  expect(held).toBeGreaterThan(turn);
  expect(read).toBeGreaterThan(held);
  expect(change).toBeGreaterThan(read);
});

test('stage3-map-publish AC-04 AC-03 (statements only) ADM-01: a confirmation holds the updates and is guarded', async () => {
  const { asked, store } = database([{ ...city, ...update(CITY, 'READY') }]);
  await store.inCity(CITY, (change) =>
    change.confirm(`update of ${CITY}`, { actorId: 'admin', at: new Date(0) }),
  );
  const at = (pattern: RegExp) => asked.findIndex((it) => pattern.test(it));
  const order = [
    at(/pg_advisory_xact_lock/),
    at(/FROM osm_import\.map_update .*FOR UPDATE$/),
    at(/^SELECT 1 FROM osm_import\.boundary_publication .*FOR UPDATE$/),
    at(/FROM city c/),
    at(
      /SET state = 'CONFIRMED', confirmed_by = \$2, confirmed_at = \$3 WHERE id = \$1 AND state = 'READY'$/,
    ),
  ];
  expect(order).not.toContain(-1);
  expect(order).toEqual(order.toSorted((a, b) => a - b));

  // A job of borders holds the row of its city until its end, so this must not wait for one.
  expect(asked.join()).not.toMatch(/FROM city WHERE .*FOR UPDATE/);

  const find = asked[order[3]!];
  expect(find).toContain("u.state IN ('QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING')");
  // Both staged tables must belong to the update, and have rows.
  for (const part of [
    'AND EXISTS (SELECT 1 FROM osm_import.district d WHERE d.city_id = c.id)',
    'AND NOT EXISTS (SELECT 1 FROM osm_import.district d WHERE d.city_id = c.id AND d.update_id IS DISTINCT FROM own.id)',
    // One row of very many, or every look at a report of a large city would be too slow.
    'AND (SELECT o.update_id FROM osm_import.object o WHERE o.city_id = c.id ORDER BY o.osm_type, o.osm_id LIMIT 1) = own.id, false)',
  ]) {
    expect(find).toContain(part);
  }
  for (const state of ['CONFIRMED', 'PUBLISHING']) {
    const found = await database([{ ...city, ...update(OTHER, state) }]).store.read(CITY);
    expect(found?.running, state).toMatchObject({ cityId: OTHER });
  }
});

test('stage3-new-city-versions AC-09 (what is found only) ADM-01 D-06: a map is outdated below the version of the search', async () => {
  const isOutdated = async (mapDataVersion: number | null) => {
    const { asked, store } = database([{ ...city, mapDataVersion, id: null, state: null }]);
    const found = await store.read(CITY);
    expect(asked[0]).toContain('r.data_version AS "mapDataVersion"');
    return found?.city.isMapOutdated;
  };
  expect(await isOutdated(MAP_DATA_VERSION - 1)).toBe(true);
  expect(await isOutdated(MAP_DATA_VERSION)).toBe(false);
  // A city without a map has nothing to be searched.
  expect(await isOutdated(null)).toBe(false);
});

test('stage3-boundary-publish AC-06 (what is found only) ADM-11 G-3: the borders of the city and those that run are read in the same statement', async () => {
  const at = '2027-01-10T10:00:00.5+02:00';
  const borders = (cityId: string, state: string) => ({
    ...{ id: `borders of ${cityId}`, cityId, cityName: name(cityId), state, confirmedBy: 'admin' },
    ...{ confirmedAt: at, leaseUntil: null, waitingForImport: false, failureCode: null },
    ...{ finishedAt: at, notDrawn: 0 },
  });
  const rows = [borders(CITY, 'PUBLISHED'), borders(OTHER, 'PUBLISHING')];
  const { asked, store } = database([{ ...city, id: null, borders: rows }]);
  const found = await store.read(CITY);
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain(
    "WHERE b.city_id = c.id OR b.state IN ('CONFIRMED', 'PUBLISHING')) AS borders",
  );
  expect(found?.borders.last).toMatchObject({
    ...{ id: `borders of ${CITY}`, confirmedAt: new Date(at), finishedAt: new Date(at) },
  });
  expect(found?.borders.running).toMatchObject({ cityId: OTHER, cityName: name(OTHER) });
  const none = await database([{ ...city, id: null, borders: null }]).store.read(CITY);
  expect(none?.borders).toEqual({ last: null, running: null });
});
