import type pg from 'pg';
import { expect, test } from 'vitest';
import { fingerprintOf, type OutlinedDistrict } from '../domain/outline.ts';
import { DRAFT_CHANGES } from '../infrastructure/boundary-changes.ts';
import { runBoundaryPublication } from './boundary-publication.ts';
import type { OutsideOptions } from './publication.ts';
import { UpdateFailure } from './source-check.ts';

const NOW = new Date('2027-01-10T10:00:00Z');
const CONFIRMED_AT = new Date('2027-01-10T09:59:00Z');
const named = (districtId: string, size: number): OutlinedDistrict => ({
  ...{ districtId, name: { uk: `Р ${districtId}`, en: `D ${districtId}` } },
  outline: { type: 'MultiPolygon', coordinates: [[[[size, 0]]]] },
});
const districts = [named('east', 1), named('north', 1), named('west', 1)];
const draft = [named('east', 2), named('west', 2)];
const base = fingerprintOf(districts);
const confirmed = {
  ...{ cityId: 'city-a', version: 4, base, releaseId: 'release-1', newProblems: 1 },
  ...{ confirmedBy: 'staff-2', confirmedAt: CONFIRMED_AT },
};
const facts = {
  ...{ cityId: 'city-a', releaseId: 'release-1', districts, draft, version: 4, base },
  ...{ savedBy: 'staff-1', savedAt: new Date(0) },
};
const moved = {
  ...{ fromDistrictId: 'east', toDistrictId: 'west' },
  ...{ buildings: 2, streetSegments: 1, areas: 1 },
};
const counted = {
  ...{ groups: [moved], buildings: [{ districtId: 'east', now: 3, after: 1 }] },
};

const STEPS: readonly (readonly [string, RegExp])[] = [
  ['confirmed', /^SELECT city_id AS "cityId", draft_version/],
  ['staging lock', /pg_try_advisory_lock/],
  ['begin', /^BEGIN$/],
  ['city', /^SELECT 1 FROM city WHERE id = \$1 FOR UPDATE$/],
  ['facts', /AS draft FROM city c/],
  ['table', /^CREATE TEMPORARY TABLE boundary_move .* ON COMMIT DROP$/],
  ['changes', /^INSERT INTO boundary_move/],
  ['counted', /^WITH change AS MATERIALIZED/],
  ['problems', /ST_Polygonize/],
  ['objects', /^UPDATE geo_object/],
  ['districts', /^UPDATE district/],
  ['boundary', /^UPDATE city SET boundary/],
  ['analyze', /^ANALYZE geo_object$/],
  ['release', /^INSERT INTO map_release/],
  ['entry', /^INSERT INTO boundary_log/],
  ['version', /^INSERT INTO boundary_draft \(/],
  ['draft', /^DELETE FROM boundary_draft_district/],
  ['published', /SET state = 'PUBLISHED'/],
  ['commit', /^COMMIT$/],
  ['rollback', /^ROLLBACK$/],
];
interface Settings {
  readonly facts?: object;
  readonly counted?: object;
  readonly newTotal?: number;
  readonly counts?: Readonly<Record<string, number>>;
  readonly locks?: boolean[];
  readonly failing?: string;
  readonly error?: Error;
}
function setUp({ failing, error = new Error('broken'), ...given }: Settings = {}) {
  const counts: Readonly<Record<string, number>> = {
    ...{ objects: 4, districts: 2, release: 1, published: 1, ...given.counts },
  };
  const locks = given.locks ?? [true];
  const steps: string[] = [];
  const statements: { text: string; values: unknown[] }[] = [];
  const step = (name: string) => {
    steps.push(name);
    return name === failing ? Promise.reject(error) : Promise.resolve();
  };
  const rowsOf: Record<string, () => unknown[]> = {
    confirmed: () => [confirmed],
    'staging lock': () => [{ taken: locks.shift() }],
    facts: () => [{ ...facts, ...given.facts }],
    counted: () => [{ ...counted, ...given.counted }],
    problems: () => [{ total: 3, newTotal: given.newTotal ?? 1 }],
  };
  const query = async (text: string, values: unknown[] = []) => {
    const statement = text.replaceAll(/\s+/g, ' ').trim();
    statements.push({ text: statement, values });
    const name = STEPS.find(([, pattern]) => pattern.test(statement))?.[0];
    if (name) await step(name);
    return { rows: (name && rowsOf[name]?.()) || [], rowCount: (name && counts[name]) || 0 };
  };
  const drawn: string[] = [];
  const options: OutsideOptions = {
    ...{ update: { id: 'borders-1', holder: 'holder-1' }, clock: { now: () => NOW } },
    wait: () => Promise.resolve(),
    ready: () => step('ready'),
    draw: async (cityId, releaseId) => {
      drawn.push(cityId, releaseId);
      await step('draw');
      return { files: new Map([['key', 'file']]), notDrawn: 4 };
    },
    upload: () => step('upload'),
  };
  const run = () => runBoundaryPublication({ query } as unknown as pg.ClientBase, options);
  const valuesOf = (name: string) =>
    statements.find(({ text }) => STEPS.find(([, it]) => it.test(text))?.[0] === name)?.values;
  return { steps, statements, drawn, run, valuesOf };
}
const LOCKED = ['confirmed', 'ready', 'staging lock', 'begin', 'city', 'facts'];
const CHECKED = [...LOCKED, 'table', 'changes', 'counted', 'problems'];
const ALL = [
  ...[...CHECKED, 'objects', 'districts', 'boundary', 'analyze', 'draw', 'upload'],
  ...['release', 'entry', 'version', 'draft', 'published', 'commit'],
];

test('stage3-boundary-publish AC-01 AC-04 (statements only) ADM-04 ADM-11 G-1 G-4: the changes are found once, by the statement of the preview, before anything is written', async () => {
  const { steps, statements, run } = setUp();
  expect(await run()).toBe(true);
  expect(steps).toEqual(ALL);

  const preview = DRAFT_CHANGES.replaceAll(/\s+/g, ' ').trim();
  const computing = statements.filter(({ text }) => text.includes('ST_SymDifference'));
  expect(computing.map(({ text }) => text)).toEqual([
    `INSERT INTO boundary_move (object_id, from_id, to_id) SELECT object_id, from_id, to_id FROM ${preview} c`,
  ]);
  const objects = statements.find(({ text }) => text.startsWith('UPDATE geo_object'))?.text;
  // Only the district, and only by the rows that were counted.
  expect(objects).toBe(
    'UPDATE geo_object g SET district_id = m.to_id FROM boundary_move m WHERE g.id = m.object_id',
  );
  const all = statements.map(({ text }) => text).join('\n');
  // Nothing staged, no saved download, and no lock that others need while the city is held.
  expect(all).not.toMatch(/'map-update'|osm_import\.(object|district|map_update)\b/);
  const own = statements.filter(({ text }) => text.startsWith('UPDATE osm_import.'));
  expect(own).toHaveLength(1);
  expect(own[0]?.text).toMatch(
    /WHERE id = \$1 AND holder = \$2 AND state = 'PUBLISHING' AND lease_until > \$5 AND confirmed_at > \$6$/,
  );
  expect(own[0]?.values).toEqual([
    ...['borders-1', 'holder-1', NOW, 4, NOW],
    new Date(NOW.getTime() - 3_600_000),
  ]);
});

test('stage3-boundary-publish AC-06 (statements only) ADM-11 G-4: it waits for another import before it holds the city', async () => {
  const { steps, statements, run } = setUp({ locks: [false, false, true] });
  await run();
  const said = statements.filter(({ text }) => text.includes('SET waiting_for_import = $3'));
  expect(said.map(({ values }) => values[2])).toEqual([true, false]);
  for (const { text } of said) expect(text).toContain('UPDATE osm_import.boundary_publication');
  expect(steps.slice(2, 7)).toEqual([...Array<string>(3).fill('staging lock'), 'begin', 'city']);
});

test.each([
  ['the draft was saved again', { facts: { version: 5 } }, 'MAP_CHANGED', LOCKED],
  ['the draft was discarded', { facts: { draft: [] } }, 'MAP_CHANGED', LOCKED],
  ['the districts changed', { facts: { districts: draft } }, 'MAP_CHANGED', LOCKED],
  ['there is a newer map', { facts: { releaseId: 'release-2' } }, 'MAP_CHANGED', LOCKED],
  [
    'an object would be in no district',
    { counted: { groups: [{ ...moved, toDistrictId: null }] } },
    ...(['PREVENTED', CHECKED.slice(0, -1)] as const),
  ],
  [
    'a district would have no buildings',
    { counted: { buildings: [{ districtId: 'east', now: 2, after: 0 }] } },
    ...(['PREVENTED', CHECKED.slice(0, -1)] as const),
  ],
  ['there are fewer new problems', { newTotal: 0 }, 'NOT_CONFIRMED', CHECKED],
  ['there are more new problems', { newTotal: 2 }, 'NOT_CONFIRMED', CHECKED],
] as const)(
  'stage3-boundary-publish AC-04 (each refusal only) ADM-11 G-2: nothing is written when %s',
  async (_case, setting, code, before) => {
    const { steps, run } = setUp(setting);
    await expect(run()).rejects.toMatchObject({ code });
    expect(steps).toEqual([...before, 'rollback']);
  },
);

test('stage3-boundary-publish AC-05 AC-04 (statements only) ADM-11 G-6: a failure at each step undoes everything', async () => {
  for (const failing of ALL.slice(ALL.indexOf('city'), -1)) {
    const error = new UpdateFailure('PUBLISH_UNAVAILABLE');
    const { steps, run } = setUp({ failing, error });
    await expect(run(), failing).rejects.toBe(error);
    expect(steps.at(-1), failing).toBe('rollback');
    expect(steps, failing).not.toContain('commit');
  }
  // What was counted must be what was written.
  for (const [step, count] of [
    ['objects', 3] as const,
    ['districts', 1] as const,
    ['release', 0] as const,
  ]) {
    const { steps, run } = setUp({ counts: { [step]: count } });
    await expect(run()).rejects.toThrow(/^(Not every|The release)/);
    expect(steps.at(-1)).toBe('rollback');
  }
  const lost = setUp({ counts: { published: 0 } });
  expect(await lost.run()).toBe(false);
  expect(lost.steps.at(-1)).toBe('rollback');
  const closed = setUp({ failing: 'ready', error: new UpdateFailure('PUBLISH_UNAVAILABLE') });
  await expect(closed.run()).rejects.toMatchObject({ code: 'PUBLISH_UNAVAILABLE' });
  expect(closed.steps).toEqual(['confirmed', 'ready']);
});

test('stage3-boundary-publish AC-01 AC-08 (statements only) ADM-04 D-09 G-5: the release keeps the data of the one before, and the draft goes', async () => {
  const { statements, drawn, run, valuesOf } = setUp();
  await run();
  const release = statements.find(({ text }) => text.startsWith('INSERT INTO map_release'));
  // The resolved one, so a second publication still names the release with the data.
  expect(release?.text).toMatch(
    /data_version, update_id, data_date, data_release_id\) SELECT \$1, city_id, \$3, data_version, update_id, data_date, COALESCE\(data_release_id, id\) FROM map_release WHERE id = \$2$/,
  );
  expect(release?.values).toEqual([drawn[1], 'release-1', NOW]);
  expect(drawn[0]).toBe('city-a');
  const changed = statements.find(({ text }) => text.startsWith('UPDATE district'));
  expect(changed?.text).toContain('manually_edited_at = $2, version = d.version + 1');
  expect(changed?.values).toEqual(['city-a', NOW]);
  // The version counts on, and without a base there is no draft.
  expect(valuesOf('version')).toEqual(['city-a', 5, null, 'staff-2', NOW]);
});

test('stage3-boundary-publish AC-07 (what is written only) ADM-10 D-08 G-9: one entry with old and new outlines and the numbers of what was moved', async () => {
  const { statements, drawn, run } = setUp();
  await run();
  const entries = statements.filter(({ text }) => text.startsWith('INSERT INTO boundary_log'));
  expect(entries).toHaveLength(1);
  const [, actorId, cityId, at, before, after] = entries[0]!.values;
  expect([actorId, cityId, at]).toEqual(['staff-2', 'city-a', NOW]);
  // Without the district that the draft does not change.
  expect(before).toEqual({ releaseId: 'release-1', districts: [districts[0], districts[2]] });
  expect(after).toEqual({
    ...{ releaseId: drawn[1], publicationId: 'borders-1', confirmedAt: CONFIRMED_AT },
    ...{ draftVersion: 4, districts: draft, moved: [moved], newProblems: 1, notDrawn: 4 },
  });
});
