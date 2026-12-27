import type { Database } from '../domain/databases.ts';
import { Failure } from '../domain/failure.ts';
import { childMessage, classifyChildError } from '../domain/messages.ts';
import { ChildError, dockerInput } from './docker.ts';

/** PostgreSQL writes the row of a failed statement into its log, and that log is kept. */
export const NO_SERVER_LOG = [
  ...['log_min_messages=panic', 'log_statement=none', 'log_min_duration_statement=-1'],
]
  .map((setting) => `-c ${setting}`)
  .join(' ');

export interface RestoreInto {
  readonly container: string;
  readonly user: string;
  /** The name on the server. */
  readonly database: string;
}

/**
 * By the pg_restore of the server itself, over its local socket: no address, no password. The dump
 * comes over the input, so the program ends with this tool.
 */
export async function pgRestore(
  { container, user, database }: RestoreInto,
  name: Database,
  dump: AsyncIterable<Buffer>,
  tables: readonly string[],
  signal: AbortSignal,
): Promise<void> {
  const restore = ['pg_restore', '--exit-on-error', '--no-owner', '--no-privileges'];
  const target = [`--username=${user}`, `--dbname=${database}`];
  const settings = ['-e', `PGOPTIONS=${NO_SERVER_LOG}`];
  try {
    await dockerInput(['exec', '-i', ...settings, container, ...restore, ...target], dump, signal);
  } catch (error) {
    if (!(error instanceof ChildError)) throw error;
    const problem = classifyChildError(error.stderr, tables);
    throw new Failure(`${name} does not restore: ${childMessage(problem, error.exitCode)}`);
  }
}
