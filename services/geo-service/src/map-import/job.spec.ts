import type pg from 'pg';
import { expect, test } from 'vitest';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import type { MapReport } from '../domain/map-report.ts';
import { runJob } from './job.ts';
import { mergeCity, WILL_CREATE, WILL_HIDE, WILL_UPDATE } from './publish.ts';
import { saveSource } from './import-city.ts';
import { testCityElements } from './domain/test-city.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const name = { uk: 'Східний', en: 'East' };
const live = { name, isActive: true, isEdited: false };
const staged = { name, isSameOutline: true };
const BOUNDARY = { uk: 'Тестове місто', en: 'Test City' };
const plain = (text: string) => text.replaceAll(/\s+/g, ' ').trim();

type Answer = { rows: unknown[]; rowCount?: number };
/** Answers each statement by a part of its text and keeps them in order. */
function fakeDatabase(answers: readonly (readonly [RegExp, () => Answer])[] = []) {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = (text: string, given: unknown[] = []) => {
    const statement = plain(text);
    statements.push(statement);
    values.push(given);
    const found = answers.find(([pattern]) => pattern.test(statement))?.[1]();
    return Promise.resolve({ rowCount: 0, ...(found ?? { rows: [] }) });
  };
  return { statements, values, db: { query } as unknown as pg.ClientBase };
}

function setUp(
  districts: unknown[],
  {
    elements = testCityElements(),
    locks = [true],
    saved = 1,
    hasObjects = true,
    mapVersion = 0,
  } = {},
) {
  const left = [...locks];
  const { statements, values, db } = fakeDatabase([
    [
      /^SELECT c\.id AS "cityId"/,
      () => ({ rows: [{ cityId: 'city-a', osmRelationId: 1, districtAdminLevel: 7 }] }),
    ],
    [/pg_try_advisory_lock/, () => ({ rows: [{ taken: left.shift() }] })],
    [/AS srid/, () => ({ rows: [{ srid: 32636 }] })],
    [/AS "hasObjects"/, () => ({ rows: [{ hasObjects }] })],
    [
      /^SELECT id, published_at, data_version FROM map_release/,
      () => ({
        rows: mapVersion ? [{ id: 'release-1', published_at: NOW, data_version: mapVersion }] : [],
      }),
    ],
    [/AS "stagedBuildings"/, () => ({ rows: districts })],
    [
      /^SELECT type, district_id AS "districtId"/,
      () => ({ rows: [{ type: 'BUILDING', districtId: 'east', count: 3, kept: 0 }] }),
    ],
    [/AS "overlappingDistricts"/, () => ({ rows: [{}] })],
    [/SET state = 'READY'/, () => ({ rows: [], rowCount: saved })],
  ]);
  const run = () =>
    runJob(db, {
      ...{ update: { id: 'update-1', holder: 'holder-1' }, clock: { now: () => NOW } },
      download: () => Promise.resolve({ elements, dataDate: NOW, sourceName: BOUNDARY }),
      wait: () => Promise.resolve(),
    });
  return { statements, values, run };
}
const row = { id: 'east', live, staged, stagedBuildings: 3 };
const at = (statements: string[], pattern: RegExp) =>
  statements.findIndex((it) => pattern.test(it));

test('stage3-map-prepare AC-05 AC-06 (statements only) ADM-01: staging, comparing and the report are one transaction of the holder', async () => {
  const { statements, run } = setUp([row], { locks: [false, false, true] });
  expect(await run()).toBe(true);
  const order = [
    ...[/SET waiting_for_import = \$3/, /^BEGIN$/, /^DELETE FROM osm_import\.object/],
    ...[/UPDATE osm_import\.district SET update_id/, /UPDATE osm_import\.object SET update_id/],
    ...[/UPDATE osm_import\.object s SET object_id/, /AS "stagedBuildings"/],
    ...[/SET state = 'READY'/, /^COMMIT$/],
  ].map((pattern) => at(statements, pattern));
  expect(order).toEqual(order.toSorted((a, b) => a - b));
  expect(order).not.toContain(-1);
  // It said once that it waits and once that it goes on.
  expect(statements.filter((it) => it.includes('SET waiting_for_import = $3'))).toHaveLength(2);
  expect(statements.find((it) => it.includes("SET state = 'READY'"))).toMatch(
    /WHERE id = \$1 AND holder = \$2 AND state = 'PREPARING' AND lease_until > \$3 AND started_at > \$7$/,
  );
  // stage3-map-publish AC-07: what the open complaints are counted by.
  expect(statements.find((it) => it.includes("SET state = 'READY'"))).toContain('effects = $8');
  // Nothing live is written.
  const written = statements.flatMap(
    (it) => /^(?:INSERT INTO|UPDATE|DELETE FROM) ([\w.]+)/.exec(it)?.[1] ?? [],
  );
  expect(written.length).toBeGreaterThan(5);
  for (const table of written) expect(table).toMatch(/^(osm_import\.|raw_|addressed$)/);

  const lost = setUp([row], { saved: 0 });
  expect(await lost.run()).toBe(false);
  expect(lost.statements.at(-1)).toBe('ROLLBACK');
});

test('stage3-map-prepare AC-05 (refusals only) D-05 G-9: an emptied district and data without districts are undone', async () => {
  const refusals: [unknown[], string][] = [
    [[{ ...row, stagedBuildings: 0 }], 'DISTRICT_EMPTIED'],
    // Kept because an admin edited it, and its buildings were not downloaded.
    [
      [row, { ...row, live: { ...live, isEdited: true }, staged: null, stagedBuildings: 0 }],
      'DISTRICT_EMPTIED',
    ],
    [[{ ...row, staged: null }], 'NO_DISTRICTS'],
  ];
  for (const [districts, code] of refusals) {
    const { statements, run } = setUp(districts);
    await expect(run()).rejects.toMatchObject({ code });
    expect(statements.at(-1)).toBe('ROLLBACK');
    expect(at(statements, /SET state = 'READY'|^COMMIT$/)).toBe(-1);
  }
  await expect(setUp([{ ...row, stagedBuildings: 0 }]).run()).rejects.toMatchObject({
    districts: [name],
  });
  // A district that disappears is only reported.
  const gone = setUp([
    { ...row, id: 'west' },
    { ...row, staged: null, stagedBuildings: 0 },
  ]);
  expect(await gone.run()).toBe(true);

  const none = setUp([row], {
    elements: testCityElements().filter((it) => it.type !== 'relation'),
  });
  await expect(none.run()).rejects.toMatchObject({ code: 'NO_DISTRICTS' });
  expect(at(none.statements, /^BEGIN$/)).toBe(-1);
});

test('stage3-map-prepare AC-03 (texts only) ADM-01: the report counts by the conditions of the publication', async () => {
  const report = setUp([row]);
  await report.run();
  const merge = fakeDatabase();
  await mergeCity(merge.db, { id: 'city-a', name, timezone: 'Europe/Kyiv' }, NOW);
  for (const condition of [WILL_CREATE, WILL_HIDE, WILL_UPDATE].map(plain)) {
    const holds = (it: string) => it.includes(condition);
    expect(report.statements.filter(holds)).toHaveLength(1);
    expect(merge.statements.filter(holds)).toHaveLength(1);
  }
  const matching = (statements: string[]) =>
    statements.filter((it) => /UPDATE osm_import\.object s SET object_id/.test(it));
  expect(matching(report.statements)).toHaveLength(2);
  expect(matching(report.statements)).toEqual(matching(merge.statements));
});

test('stage3-map-prepare AC-08 (the statement only) G-1 ADM-01: an import fills the source of a city only when it is empty', async () => {
  const { statements, db } = fakeDatabase();
  const city = { id: 'city-a', name, timezone: 'Europe/Kyiv' };
  await saveSource(db, city);
  expect(statements).toEqual([]);
  await saveSource(db, { ...city, osmRelationId: 5, districtAdminLevel: 7 });
  expect(statements).toEqual([
    'UPDATE city SET osm_relation_id = $2, osm_district_level = $3 WHERE id = $1 AND osm_relation_id IS NULL',
  ]);
});

test('stage3-new-city AC-06 (statements only) ADM-01 D-07: a report needs districts with something in them', async () => {
  const refused = async (districts: unknown[], code: string) => {
    const { statements, run } = setUp(districts, { hasObjects: false });
    await expect(run()).rejects.toMatchObject({ code });
    expect(statements.at(-1)).toBe('ROLLBACK');
  };
  const added = { ...row, live: null };
  await refused([added], 'NO_OBJECTS');
  // What says more comes first.
  await refused([{ ...row, staged: null }], 'NO_DISTRICTS');
  await refused([{ ...row, stagedBuildings: 0 }], 'DISTRICT_EMPTIED');

  // One of two new districts may be empty.
  const first = setUp([added, { ...added, id: 'west', stagedBuildings: 0 }]);
  expect(await first.run()).toBe(true);
  const saved = first.values[at(first.statements, /SET state = 'READY'/)];
  expect(saved?.[3]).toMatchObject({ sourceName: BOUNDARY });
  expect(saved?.[3]).not.toHaveProperty('mapPublishedAt');
  expect(first.statements.find((it) => it.includes('AS "hasObjects"'))).toContain(
    'WHERE city_id = $1 AND district_id IS NOT NULL',
  );
});

test('stage3-new-city-versions AC-06 (the rule only) ADM-01 D-05: a report without changes is up to date only for a current map', async () => {
  const reportFor = async (mapVersion: number) => {
    const { statements, values, run } = setUp([row], { mapVersion });
    await run();
    return values[at(statements, /SET state = 'READY'/)]?.[3];
  };
  expect(await reportFor(MAP_DATA_VERSION)).toMatchObject({ upToDate: true });
  const outdated = await reportFor(MAP_DATA_VERSION - 1);
  expect(outdated).toMatchObject({
    ...{ upToDate: false, movedObjects: 0, districts: [{ marks: [] }] },
    objects: Array.from({ length: 3 }, () => ({ added: 0, changed: 0, hidden: 0, returned: 0 })),
  });
});

test('stage3-district-follow AC-05 AC-06 (the report only) ADM-04 G-1 G-7: a district that follows again is named, also without any change', async () => {
  const follows = { ...row, live: { ...live, follows: true } };
  const { statements, values, run } = setUp([follows], { mapVersion: MAP_DATA_VERSION });
  expect(await run()).toBe(true);
  const report = values[at(statements, /SET state = 'READY'/)]?.[3] as MapReport;
  expect(report).toMatchObject({ upToDate: false, editedDistricts: 0 });
  expect(report.districts[0]).toMatchObject({ follows: true, marks: [] });
  // The borders to download by, and the districts to count, are those of this update.
  for (const pattern of [/AS "keptBorders"/, /AS "stagedBuildings"/]) {
    expect(statements[at(statements, pattern)]).toContain('follow_requested_at');
  }
  const gone = setUp([row, { ...follows, id: 'west', staged: null, stagedBuildings: 0 }]);
  expect(await gone.run()).toBe(true);
  const emptied = setUp([{ ...follows, stagedBuildings: 0 }]);
  await expect(emptied.run()).rejects.toMatchObject({ code: 'DISTRICT_EMPTIED' });
});
