import { CryptoError } from './crypto.ts';
import { Failure } from './failure.ts';

/*
 * Errors of PostgreSQL, of its programs and of the libraries can quote a row, an address or a
 * password. Only what is made here is ever printed: the step, a code, and a name of our own list.
 */
const CODE = /^[A-Za-z0-9_]{1,40}$/;

const codeOf = (error: unknown): string | null => {
  if (typeof error !== 'object' || error === null) return null;
  const { code, name } = error as { code?: unknown; name?: unknown };
  for (const value of [code, name]) if (typeof value === 'string' && CODE.test(value)) return value;
  return null;
};

export const NO_CONNECTION_FREE =
  'the database server has no free connection. A backup needs eight at a time';
export const isConnectionLimit = (error: unknown) => codeOf(error) === '53300';
/** Something of the database is not there or cannot be read. Not a lock, a limit or a missing right. */
export const isDamage = (error: unknown) => /^(3F|42(?!501)|58|XX)/.test(codeOf(error) ?? '');
export const isNoDatabase = (error: unknown) => codeOf(error) === '3D000';
const DISK_CODES = new Set(['ENOSPC', 'EDQUOT']);
export const isDiskFull = (error: unknown) => DISK_CODES.has(codeOf(error) ?? '');

/** What the operator reads instead of the error. */
export function describeFailure(error: unknown, step: string): Failure {
  if (error instanceof Failure) return error;
  if (isDiskFull(error)) return new Failure(`Failed: ${step}: the backup disk is full`);
  if (error instanceof CryptoError) {
    const isLarge = error.problem === 'TOO_LARGE';
    return new Failure(
      `Failed: ${step}: ${isLarge ? 'a file is larger than 64 GiB' : 'a file is damaged'}`,
    );
  }
  const code = codeOf(error);
  if (isConnectionLimit(error)) return new Failure(`Failed: ${step}: ${NO_CONNECTION_FREE}`);
  return new Failure(`Failed: ${step}${code ? ` (${code})` : ''}`);
}

/** The database is healthy, so nothing here may tell anybody to remove it. */
export const NOT_MIGRATED =
  'ANALYTICS_DATABASE_URL: the analytics database is not migrated. Do not remove it. ' +
  'Run pnpm --filter analytics-service db:migrate, then run the command again.';

/** Its facts can be built again, so the database is made new. Printed to be copied as it is. */
export function repairOfStatistics(container: string, database: string): string {
  const name = database.replaceAll('$', '\\$');
  return [
    'ANALYTICS_DATABASE_URL: the analytics database is missing or damaged, so nothing was saved. ' +
      'Its facts can be built again. The state of the overdue alerts is lost, so every unit above ' +
      'its threshold is reported once more. Repair it, then run pnpm backup:create again:',
    `  docker exec ${container} sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force ${name}'`,
    '  pnpm infra:up',
    '  pnpm --filter analytics-service db:migrate',
  ].join('\n');
}

export type ChildProblem =
  | { readonly kind: 'NO_CONNECTION' | 'NO_SPACE' | 'LOCK' | 'OTHER' }
  | { readonly kind: 'TABLE'; readonly table: string };

/** Reads the error text of pg_dump, pg_restore or psql and keeps only what is safe to say. */
export function classifyChildError(stderr: string, tables: readonly string[]): ChildProblem {
  if (/too many clients|remaining connection slots/i.test(stderr)) return { kind: 'NO_CONNECTION' };
  if (/no space left on device/i.test(stderr)) return { kind: 'NO_SPACE' };
  if (/lock timeout|could not obtain lock/i.test(stderr)) return { kind: 'LOCK' };
  const named = /COPY failed for table "([^"]+)"/.exec(stderr)?.[1];
  // Compared with our own list: the text itself can come from a row.
  const table = tables.find((name) => name.split('.')[1] === named);
  return table ? { kind: 'TABLE', table } : { kind: 'OTHER' };
}

export function childMessage(problem: ChildProblem, exitCode: number | null): string {
  switch (problem.kind) {
    case 'NO_CONNECTION':
      return NO_CONNECTION_FREE;
    case 'NO_SPACE':
      return 'there is no space left. For a check, raise BACKUP_CHECK_MEMORY_MB';
    case 'LOCK':
      return 'a table was locked for more than 60 seconds';
    case 'TABLE':
      return `table ${problem.table} (exit code ${exitCode ?? 'none'})`;
    case 'OTHER':
      return `exit code ${exitCode ?? 'none'}`;
  }
}
