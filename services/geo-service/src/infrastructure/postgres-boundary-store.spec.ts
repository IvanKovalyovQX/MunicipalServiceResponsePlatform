import type pg from 'pg';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PostgresBoundaryStore } from './postgres-boundary-store.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const WEST = 'aaaaaaaa-0000-4000-8000-000000000001';
const outline = {
  type: 'MultiPolygon' as const,
  coordinates: [[[[30.7654321, 50] as [number, number]]]],
};
const district = { districtId: WEST, name: { uk: 'Р', en: 'D' }, outline };
const facts = {
  ...{ cityId: CITY, releaseId: 'release-1', districts: [district], version: 0, base: null },
  ...{ savedBy: null, savedAt: null, draft: [] },
};
const at = new Date('2027-01-10T10:00:00Z');

function database(
  fault?: { readonly on: RegExp; readonly code: string },
  isKnown = true,
  found: readonly object[] = [],
) {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = (sent: string, given: unknown[] = []) => {
    const statement = sent.replaceAll(/\s+/g, ' ').trim();
    statements.push(statement);
    values.push(given);
    if (fault?.on.test(statement)) {
      return Promise.reject(Object.assign(new Error('30.7654321'), { code: fault.code }));
    }
    if (/FOR UPDATE$/.test(statement)) return Promise.resolve({ rowCount: isKnown ? 1 : 0 });
    if (/FROM city c/.test(statement)) return Promise.resolve({ rows: isKnown ? [facts] : [] });
    if (/ST_IsValidDetail/.test(statement)) {
      const row = { isValid: false, reason: 'x', longitude: 30, latitude: 50, outline };
      return Promise.resolve({ rows: [row] });
    }
    if (/ST_Equals/.test(statement)) return Promise.resolve({ rows: [{ id: WEST }] });
    return Promise.resolve({ rows: /ST_Union/.test(statement) ? found : [] });
  };
  const release = vi.fn();
  const pool = { connect: () => Promise.resolve({ query, release }) } as unknown as pg.Pool;
  return { store: new PostgresBoundaryStore(pool), statements, values, release };
}
const LIVE = /\b(INSERT INTO|UPDATE|DELETE FROM|TRUNCATE|ALTER TABLE|LOCK TABLE)\s+([\w.]+)/g;
const written = (statements: readonly string[]) =>
  statements.flatMap((it) => [...it.matchAll(LIVE)].map(([, , table]) => table));
const logged: string[] = [];
beforeEach(() => {
  logged.length = 0;
  vi.spyOn(console, 'error').mockImplementation((line: string) => void logged.push(line));
});
afterEach(() => vi.restoreAllMocks());

test('stage3-boundary-drafts AC-03 AC-04 (statements only) ADM-11 G-8: a save looks first, locks the city and writes two tables', async () => {
  const { store, statements, values } = database();
  const sent = [{ districtId: WEST, outline }];
  await store.saving(CITY, sent, async (saving) => {
    expect(saving.facts).toEqual(facts);
    expect(saving.examined).toEqual([{ isValid: false, reason: 'x', place: [30, 50], outline }]);
    expect(await saving.sameAsPublished(sent)).toEqual(new Set([WEST]));
    await saving.save({
      ...{ ...facts, version: 1, base: 'b', savedBy: 'staff-1', savedAt: at, draft: [district] },
    });
    await saving.problems([district]);
  });
  const order = [
    ...[/^BEGIN$/, /ST_IsValidDetail/, /^SELECT 1 FROM city WHERE id = \$1 FOR UPDATE$/],
    ...[/FROM city c/, /ST_Equals/, /^INSERT INTO boundary_draft \(/],
    ...[/^DELETE FROM boundary_draft_district WHERE city_id = \$1$/],
    ...[/^INSERT INTO boundary_draft_district/, /ST_Union/, /^COMMIT$/],
  ].map((one) => statements.findIndex((it) => one.test(it)));
  expect(order).not.toContain(-1);
  expect(order).toEqual(order.toSorted((a, b) => a - b));
  // `DO UPDATE SET` belongs to the first of them.
  expect(new Set(written(statements))).toEqual(
    new Set(['boundary_draft', 'SET', 'boundary_draft_district']),
  );
  expect(statements.join()).not.toMatch(/ST_MakeValid|ST_Simplify|pg_advisory|30\.765|staff-1/);
  const row = values[statements.findIndex((it) => it.startsWith('INSERT INTO boundary_draft ('))];
  expect(row).toEqual([CITY, 1, 'b', 'staff-1', at]);

  // A discard leaves the row with its version.
  const discard = database();
  await discard.store.saving(CITY, [], (saving) => saving.save({ ...facts, version: 2 }));
  expect(written(discard.statements)).toEqual(['boundary_draft', 'SET', 'boundary_draft_district']);
  expect(discard.statements.join()).not.toMatch(/ST_IsValidDetail|DELETE FROM boundary_draft /);
});

test('stage3-boundary-drafts AC-09 AC-NFR-03 (statements only) ADM-11 G-6 G-8: a reading is of one moment and waits for nobody', async () => {
  const { store, statements } = database();
  const none = { total: 0, newTotal: 0, items: [] };
  expect(await store.read(CITY, () => [district])).toEqual({ facts, problems: none, edited: [] });
  expect(statements.join()).not.toMatch(/FOR UPDATE|pg_advisory/);
  expect(written(statements)).toEqual([]);
  const reads = statements.filter((it) => /\b(district|boundary_draft)\b/.test(it));
  // The outlines and the draft in one statement, and the edited districts in another.
  expect(reads).toHaveLength(2);
  expect(reads[0]).toMatch(/boundary_draft_district/);
  expect(reads[1]).toMatch(/follow_requested_at/);
  expect(statements[0]).toBe('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

  const unchecked = database();
  expect(await unchecked.store.read(CITY, () => null)).toEqual({
    facts,
    problems: null,
    edited: [],
  });
  expect(unchecked.statements.join()).not.toMatch(/ST_Union/);
  const unknown = database(undefined, false);
  expect(await unknown.store.read(CITY, () => [])).toBeNull();
  expect(await unknown.store.saving(CITY, [], () => Promise.resolve(1))).toBeNull();
});

test.each(['57014', '25P04', 'XX000', '42601'])(
  'stage3-boundary-drafts AC-NFR-03 (statements only) ADM-11 G-6: a reading whose check ends with %s keeps the rest',
  async (code) => {
    const { store, release } = database({ on: /ST_Union/, code });
    expect(await store.read(CITY, () => [district])).toEqual({ facts, problems: null, edited: [] });
    expect(release).toHaveBeenCalledOnce();
    expect(logged).toHaveLength(1);
    expect(logged.join()).not.toContain('30.7654321');
  },
);

test.each([
  ['the shapes', /ST_IsValidDetail/, '57014'],
  ['the shapes, by PostGIS', /ST_IsValidDetail/, 'XX000'],
  ['the city', /FOR UPDATE$/, '55P03'],
  ['the comparison', /ST_Equals/, 'XX000'],
  ['the problems', /ST_Union/, '57014'],
  ['the problems, by PostGIS', /ST_Union/, 'XX000'],
])(
  'stage3-boundary-drafts AC-NFR-03 (statements only) ADM-11 G-6: nothing is saved when %s take too long',
  async (_what, on, code) => {
    const { store, statements } = database({ on, code });
    const sent = [{ districtId: WEST, outline }];
    const saving = store.saving(CITY, sent, async (it) => {
      await it.sameAsPublished(sent);
      await it.save({ ...facts, version: 1 });
      return it.problems([district]);
    });
    await expect(saving).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    expect(statements).not.toContain('COMMIT');
    expect(logged.join()).not.toContain('30.7654321');
  },
);

test('stage3-boundary-drafts AC-NFR-03 (statements only) ADM-11: a reading that knows nothing of the city fails', async () => {
  const { store } = database({ on: /FROM city c/, code: '57014' });
  await expect(store.read(CITY, () => [])).rejects.toMatchObject({ status: 503 });
});

test('stage3-boundary-page AC-05 stage3-boundary-preview AC-04 (statements only) ADM-03 O-2 G-4: all places are counted, and 100 are given, new ones first', async () => {
  const row = { kind: 'GAP', districtIds: [WEST], area: 900.5, published: false, outline };
  const { store, statements, values } = database(undefined, true, [
    { total: 140, newTotal: 120, ...row },
  ]);
  const answer = await store.read(CITY, () => [district]);
  expect(answer?.problems).toEqual({ total: 140, newTotal: 120, items: [row] });
  const place = statements.findIndex((it) => it.includes('ST_Union'));
  expect(values[place]?.slice(3)).toEqual([100, 100]);
  // Counted before the limit, in an order that does not depend on the plan.
  expect(statements[place]).toContain(
    'SELECT *, (count(*) OVER ())::int AS total, ' +
      '(count(*) FILTER (WHERE NOT published) OVER ())::int AS "newTotal" ' +
      'FROM judged ORDER BY published, area DESC, kind, ids, shape LIMIT $5',
  );
  expect(statements[place]).toMatch(/FROM chosen s$/);
});

test('stage3-boundary-page AC-03 (statements only) ADM-02 G-5: the newest map is read together with the outlines', async () => {
  const { store, statements } = database();
  await store.read(CITY, () => null);
  const [read, ...more] = statements.filter((it) => it.includes('map_release'));
  expect(more).toEqual([]);
  expect(read).toContain('ORDER BY published_at DESC LIMIT 1) AS "releaseId"');
  expect(read).toMatch(/boundary_draft_district/);
});

test.each([
  ...([/ST_IsValidDetail/, /FROM city c/, /ST_Equals/, /^INSERT INTO boundary_draft \(/] as const),
  /ST_Union/,
])(
  'stage3-boundary-page AC-NFR-03 (statements only) NFR-06 G-10: a limit of the database at %s is a 503, and nothing is saved',
  async (on) => {
    const sent = [{ districtId: WEST, outline }];
    const savingWith = (code: string) => {
      const { store, statements } = database({ on, code });
      const result = store.saving(CITY, sent, async (it) => {
        await it.sameAsPublished(sent);
        await it.save({ ...facts, version: 1 });
        return it.problems([district]);
      });
      return { result, statements };
    };
    for (const code of ['53200', '54000', '54001', '54023']) {
      const { result, statements } = savingWith(code);
      await expect(result).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
      expect(statements).not.toContain('COMMIT');
    }
    // A fault of ours stays one.
    await expect(savingWith('42601').result).rejects.toMatchObject({ code: '42601' });
    expect(logged.join()).not.toContain('30.7654321');
  },
);
