import { fork } from 'node:child_process';
import { readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { BORDER_FAILURES, type JobFailure } from '../domain/boundary-publication.ts';
import { FAILURE_CODES } from '../domain/map-update.ts';
import type { JobOutcome, RunningJob, TakenUpdate } from './supervisor.ts';

/** The memory of one job. Kyiv was not measured. */
export const JOB_HEAP_MB = 4_096;

/** All that a preparation may know: no storage keys, no Docker, no tokens of other services. */
export function jobEnv(own: NodeJS.ProcessEnv, folder: string): Record<string, string> {
  const { GEO_DATABASE_URL = '', OVERPASS_URL = '', PATH = '' } = own;
  return { GEO_DATABASE_URL, OVERPASS_URL, PATH, MAP_UPDATE_FOLDER: folder };
}

/** A publication draws and stores the map, with a storage key of its own. It asks no source. */
export function publishEnv(own: NodeJS.ProcessEnv, folder: string): Record<string, string> {
  const names = [
    ...['GEO_DATABASE_URL', 'PATH', 'HOME', 'DOCKER_HOST', 'S3_ENDPOINT', 'S3_REGION'],
    ...['TILES_BUCKET', 'MAP_S3_ACCESS_KEY', 'MAP_S3_SECRET_KEY'],
  ];
  const known = names.flatMap((name) => (own[name] ? [[name, own[name]] as const] : []));
  return { ...Object.fromEntries(known), MAP_UPDATE_FOLDER: folder };
}

export const jobArguments = () => [
  ...['--import', import.meta.resolve('tsx'), `--max-old-space-size=${JOB_HEAP_MB}`],
];

const isCode = (value: unknown): value is JobFailure =>
  [...FAILURE_CODES, ...BORDER_FAILURES].some((code) => code === value);

const isWord = (value: unknown): value is string =>
  typeof value === 'string' && /^\w{1,40}$/.test(value);
function readReason(value: unknown): { type: string; code?: string } | null {
  const { type, code } = (value ?? {}) as Record<string, unknown>;
  return isWord(type) ? { type, ...(isWord(code) && { code }) } : null;
}

/** What a job says at its end. Anything else counts as silence. */
export function readOutcome(message: unknown): JobOutcome {
  if (typeof message !== 'object' || message === null) return null;
  const { kind, code, districts, isUnsaved, reason } = message as Record<string, unknown>;
  if (kind === 'done') return { kind, ...(isUnsaved === true && { isUnsaved }) };
  if (kind !== 'failed' || !isCode(code)) return null;
  const found = readReason(reason);
  return {
    ...{ kind, code, districts: Array.isArray(districts) ? districts : [] },
    ...(found && { reason: found }),
  };
}

export function startJob(update: TakenUpdate, folder: string): RunningJob {
  const { id, holder, confirmedAt, kind } = update;
  const entry = confirmedAt ? '../publish-job.ts' : '../import-job.ts';
  const child = fork(fileURLToPath(new URL(entry, import.meta.url)), [id, holder, kind], {
    env: (confirmedAt ? publishEnv : jobEnv)(process.env, folder),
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
