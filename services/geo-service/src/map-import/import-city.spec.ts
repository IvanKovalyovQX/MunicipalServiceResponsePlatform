import pg from 'pg';
import { afterEach, expect, test, vi } from 'vitest';
import { testCityElements } from './domain/test-city.ts';
import { importCity, withDatabase } from './import-city.ts';

const city = { id: 'city-a', name: { uk: 'Альфа', en: 'Alpha' }, timezone: 'Europe/Kyiv' };

afterEach(() => vi.restoreAllMocks());

/** The newest release is the one that is there once the lock is held. */
async function run(
  atLock: string | null,
  options: { publish: boolean; decidedOn: string | null | undefined },
) {
  const asked: string[] = [];
  const query = (text: string) => {
    asked.push(text);
    return Promise.resolve({
      rows: text.includes('FROM map_release') && atLock ? [{ id: atLock }] : [],
    });
  };
  const result = await importCity({ query } as unknown as pg.Client, city, [], options).then(
    () => 'ended',
    (error: unknown) => (error as Error).message,
  );
  return { asked, result };
}
// What comes after the check, because this data is empty.
const WENT_ON = 'The data has no districts';

test('stage3-map-publish AC-09 (statements only) ADM-01 D-08: a command that waited does not replace a map published meanwhile', async () => {
  for (const [atLock, decidedOn] of [
    ['release-2', 'release-1'],
    ['release-1', null],
  ] as const) {
    const { asked, result } = await run(atLock, { publish: true, decidedOn });
    expect(result).toMatch(/^The map was published while this command waited/);
    // Read only after the lock, and nothing was staged.
    expect(asked).toHaveLength(2);
    expect(asked[0]).toContain('pg_advisory_lock');
    expect(asked[1]).toContain('FROM map_release');
  }
  expect((await run('release-1', { publish: true, decidedOn: 'release-1' })).result).toBe(WENT_ON);
  expect((await run(null, { publish: true, decidedOn: null })).result).toBe(WENT_ON);
  // A report alone changes nothing that residents see, and the seed decides nothing before.
  expect((await run('release-2', { publish: false, decidedOn: 'release-1' })).result).toBe(WENT_ON);
  expect((await run('release-2', { publish: true, decidedOn: undefined })).result).toBe(WENT_ON);
});

const HOLDER = { id: 'city-c', name: { uk: 'Гамма', en: 'Gamma' } };
const [CITY_ROW, LOCK, HOLDS, MERGE] = [
  /^SELECT 1 FROM city WHERE id = \$1 FOR UPDATE$/,
  /pg_advisory_xact_lock\(hashtext\('city-admin'\)\)/,
  /FROM city WHERE osm_relation_id = \$1 AND id <> \$2/,
  /^INSERT INTO city /,
];
const district = {
  ...{ id: 'east', stagedBuildings: 3, staged: { name: HOLDER.name, isSameOutline: true } },
  live: { name: HOLDER.name, isActive: true, isEdited: false },
};
/** Up to the merge, which is as far as these tests look. */
async function publish(
  given: { hasMap?: boolean; isTaken?: boolean; hasRelation?: boolean; districts?: object[] },
  isUnattended = false,
) {
  const { hasMap = false, isTaken = false, hasRelation = true, districts = [district] } = given;
  const asked: string[] = [];
  const answers: readonly (readonly [RegExp, () => object[]])[] = [
    [/^SELECT 1 FROM map_release/, () => (hasMap ? [{}] : [])],
    [HOLDS, () => (isTaken ? [HOLDER] : [])],
    [/AS srid/, () => [{ srid: 32636 }]],
    [/AS "hasObjects"/, () => [{ hasObjects: true }]],
    [/AS "stagedBuildings"/, () => districts],
    [
      /^SELECT type, district_id AS "districtId"/,
      () => [{ type: 'BUILDING', districtId: 'east', count: 3, kept: 0 }],
    ],
    [/AS "overlappingDistricts"/, () => [{}]],
  ];
  const query = (text: string) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    asked.push(statement);
    if (MERGE.test(statement)) return Promise.reject(new Error('merging'));
    const rows = answers.find(([pattern]) => pattern.test(statement))?.[1]() ?? [];
    return Promise.resolve({ rows, rowCount: 0 });
  };
  vi.spyOn(console, 'table').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const source = hasRelation ? { osmRelationId: 5, districtAdminLevel: 7 } : {};
  const result = await importCity(
    { query } as unknown as pg.Client,
    { ...city, ...source },
    testCityElements(),
    { publish: true, decidedOn: undefined, isUnattended },
  ).catch((error: unknown) => (error as Error).message);
  return { asked, result, at: (it: RegExp) => asked.findLastIndex((text) => it.test(text)) };
}

test('stage3-new-city-versions AC-07 AC-08 (statements only) ADM-01 D-07: a first map is refused under the lock of the cities', async () => {
  const refused = await publish({ isTaken: true });
  expect(refused.result).toMatch(
    /^Alpha was not imported: another city has the same boundary, Gamma \(city-c\)\./,
  );
  // The row first, as in the panel. The lock ends only with the transaction.
  const places = [/^BEGIN$/, CITY_ROW, LOCK, HOLDS, /^ROLLBACK$/].map(refused.at);
  expect(places).not.toContain(-1);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
  expect(refused.at(MERGE)).toBe(-1);

  const free = await publish({});
  expect(free.result).toBe('merging');
  expect(free.at(LOCK)).toBeLessThan(free.at(HOLDS));
  expect(free.at(HOLDS)).toBeLessThan(free.at(MERGE));

  // A city with a map is updated also when there are two already. A test city has no boundary.
  for (const other of [{ hasMap: true }, { hasRelation: false }]) {
    const { at, result } = await publish({ isTaken: true, ...other });
    expect(result).toBe('merging');
    expect(at(LOCK)).toBe(-1);
  }
  // Whatever the state, the level or the map of the other city is.
  const question = free.asked[free.at(HOLDS)];
  expect(question).not.toMatch(/status|awaits_opening|osm_district_level/);
});

test('stage3-new-city-versions AC-05 (the refusals) ADM-01 O-7: nobody looks at a renewal, so no district is lost in it', async () => {
  const gone = { ...district, staged: null, stagedBuildings: 0 };
  const empty = { ...district, stagedBuildings: 0 };
  const lost = 'These districts would be gone or empty: Gamma';
  expect((await publish({ hasMap: true, districts: [empty] }, true)).result).toBe(lost);
  const kept = { ...district, id: 'west' };
  expect((await publish({ hasMap: true, districts: [kept, gone] }, true)).result).toBe(lost);
  expect((await publish({ hasMap: true, districts: [gone] }, true)).result).toBe(
    'The data has no districts',
  );
  expect((await publish({ hasMap: true }, true)).result).toBe('merging');
  // The command of a person is not changed: it has printed what will happen.
  expect((await publish({ hasMap: true, districts: [empty] })).result).toBe('merging');
});

test('stage3-new-city-versions AC-05 (a lost connection, a stand-in) ADM-01 D-03: a connection lost between two queries fails the work, not the process', async () => {
  let client: pg.Client | undefined;
  vi.spyOn(pg.Client.prototype, 'connect').mockReturnValue();
  const end = vi.spyOn(pg.Client.prototype, 'end').mockReturnValue();
  const work = withDatabase('postgres://127.0.0.1:1/none', (db) => {
    client = db;
    // Without a listener this throws here, and in a real run from the socket, where nobody catches.
    expect(db.emit('error', new Error('Connection terminated unexpectedly'))).toBe(true);
    return Promise.reject(new Error('the next query failed'));
  });
  await expect(work).rejects.toThrow('the next query failed');
  expect(client).toBeInstanceOf(pg.Client);
  expect(end).toHaveBeenCalledOnce();
});
