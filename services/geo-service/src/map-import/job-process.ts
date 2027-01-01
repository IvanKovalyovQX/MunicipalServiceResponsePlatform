import { fork } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FAILURE_CODES, type FailureCode } from '../domain/map-update.ts';
import type { JobOutcome, RunningJob, TakenUpdate } from './supervisor.ts';

/** The memory of one job. Kyiv was not measured. */
export const JOB_HEAP_MB = 4_096;

/** All that a job may know: no storage keys, no Docker, no tokens of other services. */
export function jobEnv(own: NodeJS.ProcessEnv, folder: string): Record<string, string> {
  const { GEO_DATABASE_URL = '', OVERPASS_URL = '', PATH = '' } = own;
  return { GEO_DATABASE_URL, OVERPASS_URL, PATH, MAP_UPDATE_FOLDER: folder };
}

export const jobArguments = () => [
  ...['--import', import.meta.resolve('tsx'), `--max-old-space-size=${JOB_HEAP_MB}`],
];

const isCode = (value: unknown): value is FailureCode =>
  FAILURE_CODES.some((code) => code === value);

/** What a job says at its end. Anything else counts as silence. */
export function readOutcome(message: unknown): JobOutcome {
  if (typeof message !== 'object' || message === null) return null;
  const { kind, code, districts } = message as Record<string, unknown>;
  if (kind === 'done') return { kind };
  if (kind !== 'failed' || !isCode(code)) return null;
  return { kind, code, districts: Array.isArray(districts) ? districts : [] };
}

export function startJob({ id, holder }: TakenUpdate, folder: string): RunningJob {
  const child = fork(fileURLToPath(new URL('../import-job.ts', import.meta.url)), [id, holder], {
    env: jobEnv(process.env, folder),
    execArgv: jobArguments(),
    // Nothing that a job prints is kept, because it could repeat what the source wrote.
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  let said: JobOutcome = null;
  child.on('message', (message) => {
    said = readOutcome(message);
  });
  const outcome = new Promise<JobOutcome>((resolve) => {
    child.on('close', () => resolve(said));
    child.on('error', () => resolve(null));
  });
  return { outcome, kill: () => void child.kill('SIGKILL') };
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Only folders named like an update are removed, whatever else is there. */
export async function removeDownloads(parent: string, kept: readonly string[]): Promise<void> {
  const names = await readdir(parent).catch(() => []);
  for (const name of names) {
    if (UUID.test(name) && !kept.includes(name)) {
      await rm(`${parent}/${name}`, { recursive: true, force: true });
    }
  }
}
