import type pg from 'pg';
import { expect, test } from 'vitest';
import type { MapReport } from '../domain/map-report.ts';
import { runPublication, type PublicationOptions } from './publication.ts';
import { UpdateFailure } from './source-check.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const CONFIRMED_AT = new Date('2027-01-10T09:59:00Z');
const west = { uk: 'Західний', en: 'West' };
const east = { uk: 'Східний', en: 'East' };
const figures = { now: 20, added: 1, changed: 2, hidden: 1, returned: 1, after: 21 };
const report = {
  ...{ upToDate: false, dataDate: '2027-01-07T06:00:00.000Z', districts: [] },
  objects: [
    { type: 'BUILDING', ...figures, keptAsEdited: 0 },
    { type: 'AREA', ...figures, hidden: 0, keptAsEdited: 0 },
  ],
} as unknown as MapReport;
const facts = {
  ...{ report, confirmedBy: 'staff-2', confirmedAt: CONFIRMED_AT, isStaged: true },
  ...{ reportReleaseId: 'release-1', releaseId: 'release-1', reportDataVersion: 3 },
  ...{ publishedAt: new Date('2026-12-01T06:00:00Z'), dataDate: null },
};

/** The steps that can be told apart, in the order of the publication. */
const STEPS: readonly (readonly [string, RegExp])[] = [
  ['held', /^SELECT city_id AS "cityId" FROM osm_import\.map_update/],
  ['staging lock', /pg_try_advisory_lock/],
  ['begin', /^BEGIN$/],
  ['city', /FROM city WHERE id = \$1 FOR UPDATE$/],
  ['facts', /AS "isStaged"/],
  ['live', /jsonb_object_agg/],
  ['given back', /^UPDATE district d SET manually_edited_at = NULL/],
  ['updated', /^UPDATE geo_object o SET \(/],
  ['hidden', /^UPDATE geo_object o SET status = 'HIDDEN'/],
  ['created', /INSERT INTO geo_object \(/],
  ['analyze', /^ANALYZE geo_object$/],
  ['release', /^INSERT INTO map_release/],
  ['entry', /^INSERT INTO geo_audit_log/],
  ['published', /SET state = 'PUBLISHED'/],
  ['commit', /^COMMIT$/],
  ['rollback', /^ROLLBACK$/],
];

interface Settings {
  readonly facts?: object;
  readonly followed?: readonly object[];
  readonly counts?: Partial<Record<'updated' | 'hidden' | 'created' | 'published', number>>;
  readonly locks?: boolean[];
  /** The step that throws. */
  readonly failing?: string;
  readonly error?: Error;
  readonly dataVersion?: number;
  readonly hasData?: boolean;
}
function setUp({ failing, error = new Error('broken'), ...given }: Settings = {}) {
  const counts = { updated: 6, hidden: 1, created: 2, published: 1, ...given.counts };
  const locks = given.locks ?? [true];
  const steps: string[] = [];
  const statements: { text: string; values: unknown[] }[] = [];
  const step = (name: string) => {
    steps.push(name);
    return name === failing ? Promise.reject(error) : Promise.resolve();
  };
  const rowsOf: Record<string, () => unknown[]> = {
    held: () => [{ cityId: 'city-a' }],
    'staging lock': () => [{ taken: locks.shift() }],
    city: () => [{ id: 'city-a', name: west, timezone: 'Europe/Kyiv' }],
    facts: () => [{ ...facts, ...given.facts }],
    'given back': () => [...(given.followed ?? [])],
    live: () => [{ objects: { BUILDING: 20 }, districts: [west, east] }],
  };
  const query = async (text: string, values: unknown[] = []) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    statements.push({ text: statement, values });
    const name = STEPS.find(([, pattern]) => pattern.test(statement))?.[0];
    if (name) await step(name);
    return {
      rows: (name && rowsOf[name]?.()) || [],
      rowCount: (name && counts[name as keyof typeof counts]) || 0,
    };
  };
  const options: PublicationOptions = {
    ...{ update: { id: 'update-1', holder: 'holder-1' }, clock: { now: () => NOW } },
    ...{ dataVersion: given.dataVersion ?? 3, wait: () => Promise.resolve() },
    ready: () => step('ready'),
    draw: async () => {
      await step('draw');
      return { files: new Map([['key', 'file']]), notDrawn: 4 };
    },
    upload: () => step('upload'),
    saveMark: async () => {
      await step('mark');
      return given.hasData !== false;
    },
  };
  return {
    ...{ steps, statements },
    run: () => runPublication({ query } as unknown as pg.ClientBase, options),
  };
}
const ALL = [
  ...['held', 'ready', 'staging lock', 'begin', 'city', 'facts', 'live', 'given back'],
  ...['updated', 'hidden', 'created', 'analyze', 'live', 'draw', 'upload'],
  ...['release', 'entry', 'mark', 'published', 'commit'],
];

test('stage3-map-publish AC-02 AC-03 AC-05 (statements only) ADM-01: locks first, then checks, then the merge', async () => {
  const { steps, statements, run } = setUp();
  expect(await run()).toEqual({ isPublished: true, isSaved: true });
  expect(steps).toEqual(ALL);

  const own = (them: typeof statements) =>
    them.filter(({ text }) => /^UPDATE osm_import\.map_update/.test(text));
  // Only the last statement holds the row that start, cancel and the lease need.
  expect(own(statements)).toHaveLength(1);
  const last = own(statements)[0];
  expect(last?.text).toMatch(
    /WHERE id = \$1 AND holder = \$2 AND state = 'PUBLISHING' AND lease_until > \$5 AND confirmed_at > \$6$/,
  );
  expect(last?.values).toEqual([
    ...['update-1', 'holder-1', NOW, 4, NOW],
    new Date(NOW.getTime() - 3_600_000),
  ]);
  const staging = statements.filter(({ text }) =>
    /(INSERT INTO|UPDATE|DELETE FROM|TRUNCATE) osm_import\.(object|district)/.test(text),
  );
  expect(staging.length).toBeGreaterThan(1);
  for (const { text } of staging)
    expect(text).toMatch(/UPDATE osm_import\.object (s )?SET object_id/);

  // While another import is running it says so, before its transaction.
  const waiting = setUp({ locks: [false, false, true] });
  await waiting.run();
  const said = waiting.statements.filter(({ text }) =>
    text.includes('SET waiting_for_import = $3'),
  );
  expect(said.map(({ values }) => values[2])).toEqual([true, false]);
  const begin = waiting.statements.findIndex(({ text }) => text === 'BEGIN');
  expect(waiting.statements.indexOf(said[1]!)).toBeLessThan(begin);
});

test('stage3-map-publish AC-03 ADM-01: each changed fact stops it', async () => {
  // The marks of both staged tables are one question to the database.
  const { statements, run } = setUp();
  await run();
  const asked = statements.find(({ text }) => text.includes('AS "isStaged"'))?.text;
  for (const table of ['district', 'object']) {
    expect(asked).toContain(`EXISTS (SELECT 1 FROM osm_import.${table} WHERE city_id = $2)`);
    expect(asked).toContain(
      `NOT EXISTS (SELECT 1 FROM osm_import.${table} WHERE city_id = $2 AND update_id IS DISTINCT FROM u.id)`,
    );
  }
  for (const setting of [
    { facts: { isStaged: false } },
    { facts: { releaseId: 'release-2' } },
    { facts: { releaseId: null } },
    { facts: { report: null } },
    { dataVersion: 4 },
  ]) {
    const changed = setUp(setting);
    await expect(changed.run()).rejects.toMatchObject({ code: 'MAP_CHANGED' });
    expect(changed.steps).toEqual([...ALL.slice(0, 6), 'rollback']);
  }
  for (const counts of [
    ...[{ created: 1 }, { created: 3 }, { updated: 5 }, { updated: 7 }, { hidden: 0 }],
    { hidden: 2 },
  ]) {
    const other = setUp({ counts });
    await expect(other.run()).rejects.toMatchObject({ code: 'MAP_CHANGED' });
    expect(other.steps).toEqual([...ALL.slice(0, 11), 'rollback']);
  }
});

test('stage3-map-publish AC-05 ADM-01: a failure at each step undoes everything', async () => {
  const unavailable = new UpdateFailure('PUBLISH_UNAVAILABLE');
  for (const [failing, error] of [
    ...[
      'city',
      'facts',
      'given back',
      'updated',
      'hidden',
      'created',
      'analyze',
      'release',
      'entry',
    ].map((name) => [name, new Error('database')] as const),
    // Mixed-up tiles.
    ['draw', new Error('mixed up')] as const,
    ...[['draw', unavailable] as const, ['upload', unavailable] as const],
    ...[['mark', new Error('disk')] as const, ['published', new Error('database')] as const],
  ]) {
    const { steps, run } = setUp({ failing, error });
    await expect(run(), failing).rejects.toBe(error);
    expect(steps.at(-1), failing).toBe('rollback');
    expect(steps, failing).not.toContain('commit');
  }

  // It was lost to the limit or to another holder. That is no failure of its own to tell.
  const lost = setUp({ counts: { published: 0 } });
  expect(await lost.run()).toMatchObject({ isPublished: false });
  expect(lost.steps.at(-1)).toBe('rollback');

  // Nobody knows whether this commit counted, so the job writes nothing about it.
  const unanswered = setUp({ failing: 'commit' });
  await expect(unanswered.run()).rejects.toThrow('broken');
  const states = unanswered.statements.filter(({ text }) => /SET state = /.test(text));
  expect(states.map(({ text }) => /SET state = '(\w+)'/.exec(text)?.[1])).toEqual(['PUBLISHED']);
});

test('stage3-map-publish AC-NFR-01 AC-05 (order only) ADM-01: without Docker, image or storage settings nothing is locked', async () => {
  const { steps, run } = setUp({
    ...{ failing: 'ready', error: new UpdateFailure('PUBLISH_UNAVAILABLE') },
  });
  await expect(run()).rejects.toMatchObject({ code: 'PUBLISH_UNAVAILABLE' });
  expect(steps).toEqual(['held', 'ready']);
});

test('stage3-map-publish AC-08 (statements only) ADM-10 D-07: the entry is written with the release', async () => {
  const { statements, run } = setUp();
  await run();
  const valuesOf = (pattern: RegExp) =>
    statements.filter(({ text }) => pattern.test(text)).map(({ values }) => values);
  const [release] = valuesOf(/^INSERT INTO map_release/);
  const releaseId = release?.[0];
  expect(release?.slice(1)).toEqual(['city-a', NOW, 3, 'update-1', report.dataDate]);
  const entries = valuesOf(/^INSERT INTO geo_audit_log/);
  expect(entries).toHaveLength(1);
  const [, actorId, cityId, before, after, at] = entries[0]!;
  expect([actorId, cityId, at]).toEqual(['staff-2', 'city-a', NOW]);
  const live = {
    ...{ objects: { BUILDING: 20, STREET_SEGMENT: 0, AREA: 0 }, districts: [west, east] },
  };
  expect(before).toEqual({
    ...{ releaseId: 'release-1', publishedAt: facts.publishedAt, dataDate: null },
    ...live,
  });
  expect(after).toEqual({
    ...{ releaseId, publishedAt: NOW, dataDate: report.dataDate, ...live },
    ...{ updateId: 'update-1', confirmedAt: CONFIRMED_AT, notDrawn: 4 },
    added: { BUILDING: 1, STREET_SEGMENT: 0, AREA: 1 },
    changed: { BUILDING: 2, STREET_SEGMENT: 0, AREA: 2 },
    hidden: { BUILDING: 1, STREET_SEGMENT: 0, AREA: 0 },
    returned: { BUILDING: 1, STREET_SEGMENT: 0, AREA: 1 },
  });
});

test('stage3-new-city-versions AC-01 (statements only) ADM-01 D-02: every publication saves its data', async () => {
  const { steps, statements, run } = setUp();
  expect(await run()).toEqual({ isPublished: true, isSaved: true });
  expect(steps.indexOf('mark')).toBeGreaterThan(steps.indexOf('release'));
  // Whether a city file names the city is not asked, and no name is given to it.
  expect(statements.filter(({ text }) => text.includes('osm_download_name'))).toEqual([]);

  // A person removed the download: the map is published all the same.
  const { steps: others, run: runWithout } = setUp({ hasData: false });
  expect(await runWithout()).toEqual({ isPublished: true, isSaved: false });
  expect(others.at(-1)).toBe('commit');
});

test('stage3-district-follow AC-05 AC-10 (statements only) ADM-04 ADM-10 G-9: the marks go before the merge, and the entry names them', async () => {
  const entryOf = (them: readonly { text: string; values: unknown[] }[]) =>
    them.find(({ text }) => text.startsWith('INSERT INTO geo_audit_log'))?.values[4];
  const without = setUp();
  await without.run();
  expect(entryOf(without.statements)).not.toHaveProperty('followedDistricts');

  const was = { name: east, manuallyEditedAt: CONFIRMED_AT };
  const followed = ['b', 'a'].map((districtId) => ({ districtId, ...was }));
  const reported = (...follows: readonly boolean[]) => ({
    report: { ...report, districts: follows.map((it) => (it ? { follows: true } : {})) },
  });
  // A report that an older import process prepared does not name them, so nobody has confirmed it.
  for (const given of [reported(), reported(true, false), reported(true, true, true)]) {
    const other = setUp({ followed, facts: given });
    await expect(other.run()).rejects.toMatchObject({ code: 'MAP_CHANGED' });
    expect(other.steps.at(-1)).toBe('rollback');
    expect(other.steps).not.toContain('updated');
  }
  const { steps, statements, run } = setUp({ followed, facts: reported(true, false, true) });
  await run();
  expect(steps.indexOf('given back')).toBeLessThan(steps.indexOf('updated'));
  expect(steps.indexOf('given back')).toBeGreaterThan(steps.indexOf('begin'));
  const giving = statements.find(({ text }) => text.startsWith('UPDATE district d SET manually'));
  expect(giving?.text).toMatch(
    /follow_requested_at = NULL, version = d\.version \+ 1 .* d\.status = 'ACTIVE' AND COALESCE\(d\.follow_requested_at > d\.manually_edited_at, false\)/,
  );
  expect(entryOf(statements)).toMatchObject({
    followedDistricts: [
      { districtId: 'a', ...was },
      { districtId: 'b', ...was },
    ],
  });
});
