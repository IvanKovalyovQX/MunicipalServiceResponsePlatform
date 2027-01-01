import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { LOGS, PORTS, stackEnv, url } from '../../stack/env.ts';
import { expect } from './test.ts';
import { query } from './complaints.ts';

const folder = fileURLToPath(new URL('../../../../services/analytics-service', import.meta.url));
const environment = () => ({ ...process.env, ...stackEnv() });

/** There is no address for the facts yet, so tests read the database of the stack. */
export const analyticsRows = <T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
) => query<T>(stackEnv().ANALYTICS_DATABASE_URL, text, values);

export interface Fact extends pg.QueryResultRow {
  readonly submitted_at: Date | null;
  readonly first_unit_id: string | null;
  readonly unit_id: string | null;
  readonly state: string | null;
  readonly state_version: number;
  readonly is_overdue: boolean;
  readonly rejected_unit_id: string | null;
}
export const factOf = async (id: string) =>
  (await analyticsRows<Fact>('SELECT * FROM complaint_fact WHERE complaint_id = $1', [id]))[0];
export const closingsOf = (id: string) =>
  analyticsRows('SELECT * FROM complaint_closing WHERE complaint_id = $1 ORDER BY resolution_no', [
    id,
  ]);
/** Until the newest action on a complaint is in the facts. */
export const untilFact = (id: string, state: string, version: number) =>
  expect
    .poll(async () => {
      const fact = await factOf(id);
      return [fact?.state, fact?.state_version];
    }, PATIENCE)
    .toEqual([state, version]);
const PATIENCE = { timeout: 60_000 };

const answers = () =>
  fetch(`${url('analytics')}/health/ready`).then(
    ({ ok }) => ok,
    () => false,
  );

/** Ends the program of this stack, which listens on a port that nothing else uses. */
export async function stopAnalytics(): Promise<void> {
  const list = ['-t', `-iTCP:${PORTS.analytics}`, '-sTCP:LISTEN'];
  const [id] = execFileSync('lsof', list, { encoding: 'utf8' }).trim().split('\n');
  process.kill(Number(id), 'SIGTERM');
  await expect.poll(answers, PATIENCE).toBe(false);
}

/** The program again. `log-scan.spec.ts` reads its output too. */
export async function startAnalytics(): Promise<ChildProcess> {
  const log = openSync(new URL('analytics-service-again.log', LOGS), 'a');
  const args = ['--import', 'tsx', 'src/main.ts'];
  const stdio = ['ignore', log, log] as const;
  const child = spawn(process.execPath, args, {
    ...{ cwd: folder, env: environment(), stdio: [...stdio] },
  });
  await expect.poll(answers, PATIENCE).toBe(true);
  return child;
}
export async function end(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const ended = once(child, 'exit');
  child.kill('SIGTERM');
  await ended;
}

/**
 * For a file that needs the statistics and can run after `analytics-outage.spec.ts`, which ends the
 * program it started. Returns what to call at the end.
 */
export async function needAnalytics(): Promise<() => Promise<void>> {
  if (await answers()) return () => Promise.resolve();
  const child = await startAnalytics();
  return () => end(child);
}

/** Returns what the command prints. Fails when it fails. */
export const rebuildFacts = () =>
  execFileSync('pnpm', ['run', 'facts:rebuild'], {
    ...{ cwd: folder, env: environment(), encoding: 'utf8' as const },
  });
