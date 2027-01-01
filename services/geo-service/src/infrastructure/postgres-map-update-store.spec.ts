import type pg from 'pg';
import { expect, test } from 'vitest';
import { PostgresMapUpdateStore } from './postgres-map-update-store.ts';

const [CITY, OTHER] = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
];
const name = (text: string) => ({ uk: text, en: text });
const city = {
  ...{ cityId: CITY, cityName: name('Here'), enabled: true, hasSource: true, mapPublishedAt: null },
  ...{ newestReleaseId: 'release', isStaged: true, seenAt: null },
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
