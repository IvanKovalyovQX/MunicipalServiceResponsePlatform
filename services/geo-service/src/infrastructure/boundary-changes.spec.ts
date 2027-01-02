import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { conflict } from '../application/problems.ts';
import { DRAFT_CHANGES, PostgresBoundaryChanges } from './boundary-changes.ts';
import { assignedDistricts } from './district-assignment.ts';
import { openChangesPool } from './pools.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const facts = { cityId: CITY, releaseId: 'release-1', districts: [], version: 1, draft: [] };
const row = {
  ...{ objectId: 'o', type: 'BUILDING', detail: null, fromDistrictId: 'e', toDistrictId: 'w' },
  bbox: [30, 50, 31, 51],
};
const found = {
  ...{ groups: [], movedIds: ['o'], buildings: [] },
  items: [
    { ...row, title: { uk: 'А', en: 'A' }, address: null },
    { ...row, title: null, address: 'вулиця 30.7654321' },
  ],
};
const logged: string[] = [];
beforeEach(() => {
  logged.length = 0;
  vi.spyOn(console, 'error').mockImplementation((line: string) => void logged.push(line));
});
afterEach(() => vi.restoreAllMocks());

function database(fault?: { readonly on: RegExp; readonly error: Error }, isKnown = true) {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = (sent: string, given: unknown[] = []) => {
    const statement = sent.replaceAll(/\s+/g, ' ').trim();
    statements.push(statement);
    values.push(given);
    if (fault?.on.test(statement)) return Promise.reject(fault.error);
    if (/FROM city c/.test(statement)) return Promise.resolve({ rows: isKnown ? [facts] : [] });
    return Promise.resolve({ rows: /ST_SymDifference/.test(statement) ? [found] : [] });
  };
  const release = vi.fn();
  const connect = () =>
    fault?.on.test('connect') ? Promise.reject(fault.error) : Promise.resolve({ query, release });
  const store = new PostgresBoundaryChanges({ connect } as unknown as pg.Pool);
  return { store, statements, values, release };
}
const coded = (code: string) => Object.assign(new Error('30.7654321'), { code });
const nothing = () => undefined;

test('stage3-boundary-preview AC-07 AC-NFR-02 (statements only) ADM-11 G-2 G-5: one moment, no lock, no write, and limits of its own', async () => {
  const { store, statements, values, release } = database();
  const answer = await store.count(CITY, nothing);
  expect(statements[0]).toBe('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  expect(statements[1]).toMatch(/lock_timeout.*statement_timeout.*transaction_timeout/);
  expect(values[1]).toEqual(['2000', '3000', '3500']);
  expect(statements[2]).toContain("set_config('jit', 'off', true)");
  expect(statements[3]).toMatch(/FROM city c/);
  expect(statements[4]).toMatch(/ST_SymDifference/);
  expect(statements.slice(5)).toEqual(['COMMIT']);
  expect(values[4]).toEqual([CITY, 100]);
  expect(statements.join()).not.toMatch(
    /FOR (UPDATE|SHARE)|pg_advisory|INSERT|UPDATE |DELETE|TRUNCATE/,
  );
  expect(release).toHaveBeenCalledExactlyOnceWith(false);
  // As everywhere, data of an earlier import is called by its address.
  expect(answer?.changes.items.map(({ title }) => title.en)).toEqual(['A', 'вулиця 30.7654321']);
  expect(answer?.changes.items[1]).not.toHaveProperty('address');
});

test('stage3-boundary-preview AC-02 (statements only) ADM-02 D-13 G-1: the changes are found with the assignment of an import', () => {
  expect(DRAFT_CHANGES).toContain(assignedDistricts('object', 'shown'));
});

test('stage3-boundary-preview AC-08 (statements only) ADM-11: nothing is counted for a draft that is not wanted or a city that is not there', async () => {
  const refused = database();
  const refusal = conflict([{ field: 'draft', reason: 'REQUIRED' }]);
  const counting = refused.store.count(CITY, () => {
    throw refusal;
  });
  await expect(counting).rejects.toBe(refusal);
  const unknown = database(undefined, false);
  expect(await unknown.store.count(CITY, nothing)).toBeNull();
  for (const { statements, release } of [refused, unknown]) {
    expect(statements.join()).not.toContain('ST_SymDifference');
    expect(release).toHaveBeenCalledOnce();
  }
});

test.each([
  ...['57014', '25P04', '55P03', '53200', '54000', '54001', '54023', 'XX000'].map(
    (code) => [code, /ST_SymDifference/, coded(code)] as const,
  ),
  [
    ...(['no free connection', /^connect$/] as const),
    new Error('timeout exceeded when trying to connect'),
  ] as const,
])(
  'stage3-boundary-preview AC-NFR-02 (statements only) NFR-07 O-1 G-4 G-5: %s is a 503 without numbers',
  async (_what, on, error) => {
    const { store, statements } = database({ on, error });
    await expect(store.count(CITY, nothing)).rejects.toMatchObject({
      ...{ status: 503, code: 'SERVICE_UNAVAILABLE' },
    });
    expect(statements).not.toContain('COMMIT');
    expect(logged).toHaveLength(1);
    expect(logged.join()).not.toContain('30.7654321');
  },
);

test('stage3-boundary-preview AC-NFR-02 (statements only) NFR-07: a fault of ours stays one', async () => {
  const { store } = database({ on: /ST_SymDifference/, error: coded('42601') });
  await expect(store.count(CITY, nothing)).rejects.toMatchObject({ code: '42601' });
});

test('stage3-boundary-preview AC-NFR-02 (settings only) NFR-07 G-5: it has one connection of its own', async () => {
  const pool = openChangesPool('postgres://nobody@localhost:1/none');
  expect(pool.options).toMatchObject({
    ...{ max: 1, connectionTimeoutMillis: 1_000 },
    ...{ statement_timeout: 3_000, query_timeout: 3_500 },
  });
  await pool.end();
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  expect(main).toContain('new PostgresBoundaryChanges(openChangesPool(database))');
  expect(main.match(/openChangesPool\(/g)).toHaveLength(1);
});
