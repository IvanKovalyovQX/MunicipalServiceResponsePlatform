import type pg from 'pg';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { conflict } from '../application/problems.ts';
import { inTransaction } from './admin-database.ts';
import { openAdminPool } from './pools.ts';
import { PostgresCityStore } from './postgres-city-store.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const row = { id: CITY, name: { uk: 'А', en: 'A' }, timezone: 'Europe/Kyiv', enabled: true };
const coded = (code: string) => Object.assign(new Error('secret text'), { code });

const log = vi.fn();
beforeEach(() => {
  log.mockClear();
  vi.spyOn(console, 'error').mockImplementation(log);
});
afterEach(() => vi.restoreAllMocks());

/** Notes every statement, and fails at the one that contains `at`. */
function standIn({ at, error }: { at?: string; error?: Error } = {}) {
  const statements: string[] = [];
  const values: unknown[] = [];
  const release = vi.fn();
  const query = (text: string, given: unknown[] = []) => {
    statements.push(text.replaceAll(/\s+/g, ' '));
    values.push(given);
    if (at && error && text.includes(at)) return Promise.reject(error);
    return Promise.resolve({ rows: [{ ...row, version: 1 }] });
  };
  const connect = () =>
    at === 'connect' ? Promise.reject(error!) : Promise.resolve({ query, release });
  return { pool: { query, connect } as unknown as pg.Pool, statements, values, release };
}

test('stage3-cities AC-08 (settings only) C-2: the pool of the admins is small and does not wait long', async () => {
  const pool = openAdminPool('postgres://nobody@localhost:1/none');
  expect(pool.options).toMatchObject({
    ...{ max: 2, connectionTimeoutMillis: 1_000 },
    ...{ statement_timeout: 2_000, query_timeout: 2_500 },
  });
  await pool.end();
});

test('stage3-cities AC-08 AC-09 (statements only) C-2: limits, the lock of the city, that of all changes, then the work', async () => {
  const { pool, statements, values, release } = standIn();
  await new PostgresCityStore(pool).inCity(CITY, async (change) => {
    await change.others();
    await change.save({ ...change.known, enabled: false, version: 2 });
    await change.record({
      ...{ actorId: CITY, cityId: CITY, action: 'disabled', at: new Date(0) },
      ...{ before: change.known, after: change.known },
    });
  });
  const expected = [
    ...['BEGIN', /lock_timeout.*statement_timeout.*transaction_timeout/, /FROM city .*FOR UPDATE$/],
    /^SELECT EXISTS \(SELECT 1 FROM map_release/,
    ...[/pg_advisory_xact_lock/, /^SELECT name, osm_relation_id/, /^UPDATE city SET/],
    ...[/^INSERT INTO geo_audit_log/, 'COMMIT'],
  ];
  expect(statements).toHaveLength(expected.length);
  for (const [index, one] of expected.entries()) expect(statements[index]).toMatch(one);
  expect(values[1]).toEqual(['2000', '2000', '3000']);
  expect(release).toHaveBeenCalledWith(false);
});

test.each([
  ['a lock', 'FOR UPDATE', coded('55P03')],
  ['the lock of all changes', 'advisory', coded('55P03')],
  ['a statement', 'UPDATE city', coded('57014')],
  ['the transaction', 'UPDATE city', coded('25P04')],
  ['a lost connection', 'UPDATE city', new Error('Connection terminated unexpectedly')],
  ['no answer', 'COMMIT', new Error('Query read timeout')],
  ['no server', 'connect', coded('ECONNREFUSED')],
  ['no free connection', 'connect', new Error('timeout exceeded when trying to connect')],
])(
  'stage3-cities AC-08 (mapping only) C-2: %s is a 503 and not saved',
  async (_what, at, error) => {
    const { pool, statements, release } = standIn({ at, error });
    const change = new PostgresCityStore(pool).inCity(CITY, (it) => it.save(it.known));
    await expect(change).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
    if (at !== 'COMMIT') expect(statements).not.toContain('COMMIT');
    // Closing the connection undoes the transaction.
    if (at !== 'connect') expect(release).toHaveBeenCalledWith(true);
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret text');
  },
);

test('stage3-cities AC-08 (mapping only) C-2: the list is a 503 too, and a fault stays a fault', async () => {
  const page = { afterId: null, limit: 50 };
  const slow = standIn({ at: 'FROM city', error: coded('57014') });
  await expect(new PostgresCityStore(slow.pool).list(page)).rejects.toMatchObject({ status: 503 });
  const fault = coded('42703');
  const wrong = standIn({ at: 'FROM city', error: fault });
  await expect(new PostgresCityStore(wrong.pool).list(page)).rejects.toBe(fault);
  await expect(
    new PostgresCityStore(wrong.pool).inCity(CITY, () => Promise.resolve()),
  ).rejects.toBe(fault);
});

test('stage3-cities AC-08 (statements only): a refusal is rolled back and the connection is kept', async () => {
  const { pool, statements, release } = standIn();
  const refusal = conflict([{ field: 'name.uk', reason: 'REUSED' }]);
  await expect(inTransaction(pool, () => Promise.reject(refusal))).rejects.toBe(refusal);
  expect(statements.at(-1)).toBe('ROLLBACK');
  expect(release).toHaveBeenCalledWith(false);
});
