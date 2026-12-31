import { expect, test } from 'vitest';
import { CryptoError } from './crypto.ts';
import { Failure, refuse } from './failure.ts';
import {
  childMessage,
  classifyChildError,
  describeFailure,
  isDamage,
  repairOfStatistics,
} from './messages.ts';
import { ageLines, formatDuration, formatSize, proofLine, type Proof } from './proofs.ts';

const CANARY = 'canary-text backup';
const TABLES = ['public.complaint', 'public.media'];
const HOUR = 60 * 60 * 1000;

test('AC-NFR-01 invariant 8: an error becomes its step and code, never its own words', () => {
  const error = Object.assign(new Error(`Key (email)=(${CANARY}) exists`), {
    ...{ code: '23505', detail: `Failing row contains (${CANARY})` },
    cause: new Error('postgres://user:password@host/db'),
  });
  expect(describeFailure(error, 'saving the database geo').message).toBe(
    'Failed: saving the database geo (23505)',
  );
});

test('AC-NFR-01 invariant 8: a code that is not a code is left out', () => {
  const error = Object.assign(new Error(CANARY), { code: `x ${CANARY}`, name: CANARY });
  expect(describeFailure(error, 'copying').message).toBe('Failed: copying');
  for (const strange of [CANARY, null, undefined, 5]) {
    expect(describeFailure(strange, 'copying').message).toBe('Failed: copying');
  }
});

test('AC-06 AC-NFR-02: a full disk, a full server and a huge file are named', () => {
  const coded = (code: string) => Object.assign(new Error('x'), { code });
  expect(describeFailure(coded('ENOSPC'), 's').message).toContain('disk is full');
  expect(describeFailure(coded('53300'), 's').message).toContain(
    'no free connection. A backup needs eight at a time',
  );
  expect(describeFailure(new CryptoError('TOO_LARGE'), 's').message).toContain('64 GiB');
  expect(describeFailure(refuse('own words'), 's')).toMatchObject({
    ...{ message: 'own words', exitCode: 2 },
  });
  expect(describeFailure(new Failure('own words'), 's').exitCode).toBe(1);
});

test('AC-02 B-5 (text only) stage2-threshold-state AC-10 (the repair): the repair names the container and the database, ready to be copied', () => {
  expect(repairOfStatistics('msrp-postgres-1', 'analytics').split('\n')).toEqual([
    'ANALYTICS_DATABASE_URL: the analytics database is missing or damaged, so nothing was saved. Its facts can be built again. The state of the overdue alerts is lost, so every unit above its threshold is reported once more. Repair it, then run pnpm backup:create again:',
    `  docker exec msrp-postgres-1 sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force analytics'`,
    '  pnpm infra:up',
    '  pnpm --filter analytics-service db:migrate',
  ]);
});

test.each<readonly [string, boolean]>([
  ['42P01', true],
  ['3F000', true],
  ['58P01', true],
  ['XX001', true],
  // A right is missing, no connection is free, a table is locked, the server stops, no login.
  ...(['42501', '53300', '55P03', '57P01', '28P01', 'ENOSPC'] as const).map(
    (code) => [code, false] as const,
  ),
])('B-5: with the code %s the statistics are damaged: %s', (code, expected) => {
  expect(isDamage(Object.assign(new Error('x'), { code }))).toBe(expected);
});

test('AC-NFR-01 invariant 8: a table name is said only when it is in our own list', () => {
  const copyError = (table: string) =>
    `pg_restore: error: COPY failed for table "${table}": ERROR: ... DETAIL: (${CANARY})`;
  const known = classifyChildError(copyError('complaint'), TABLES);
  expect(childMessage(known, 1)).toBe('table public.complaint (exit code 1)');
  const strange = classifyChildError(copyError(CANARY), TABLES);
  expect(childMessage(strange, 1)).toBe('exit code 1');
});

test.each([
  ['FATAL: sorry, too many clients already', 'no free connection'],
  ['FATAL: remaining connection slots are reserved', 'no free connection'],
  ['ERROR: could not extend file: No space left on device', 'BACKUP_CHECK_MEMORY_MB'],
  ['ERROR: canceling statement due to lock timeout', 'locked for more than 60 seconds'],
  [CANARY, 'exit code 1'],
])('AC-NFR-01: %j of a program is told in our own words', (stderr, expected) => {
  const message = childMessage(classifyChildError(stderr, TABLES), 1);
  expect(message).toContain(expected);
  expect(message).not.toContain(CANARY);
});

const proof = (over: Partial<Proof> = {}): Proof => ({
  ...{ name: 'Files', checked: 3, unit: 'photos and videos', problems: [] },
  ...over,
});

test('AC-02 AC-03: a proof prints PASS, FAIL or NOTHING TO CHECK', () => {
  expect(proofLine(proof())).toBe('PASS Files (3 photos and videos)');
  expect(proofLine(proof({ checked: 0 }))).toBe('NOTHING TO CHECK Files');
  expect(proofLine(proof({ problems: ['a is damaged'] }))).toBe('FAIL Files: a is damaged');
  // A problem is never hidden behind an empty count.
  expect(proofLine(proof({ checked: 0, problems: ['a'] }))).toBe('FAIL Files: a');
  expect(proofLine(proof({ problems: ['1', '2', '3', '4', '5', '6', '7'] }))).toBe(
    'FAIL Files: 1; 2; 3; 4; 5; and 2 more',
  );
});

test('AC-02 D-3: data older than 24 hours warns', () => {
  expect(ageLines(24 * HOUR)).toEqual(['Age of the data: 24 h']);
  expect(ageLines(24 * HOUR + 1)[1]).toContain('WARNING');
  expect(ageLines(-1000)[0]).toContain('check the clock');
});

test('AC-01: durations and sizes are readable', () => {
  expect([74_000, 600_000, 5 * HOUR, 96 * HOUR].map(formatDuration)).toEqual([
    ...['74 s', '10 min', '5 h', '4 days'],
  ]);
  expect([12, 1_500, 2_100_000_000].map(formatSize)).toEqual(['12 bytes', '1.5 KB', '2.1 GB']);
});
