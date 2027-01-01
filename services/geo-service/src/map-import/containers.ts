import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { UpdateFailure } from './source-check.ts';

const IMAGE = 'msrp-tippecanoe';
/** One district of a large city. Not measured. */
export const CONTAINER_LIMIT_MS = 10 * 60_000;
const SHORT_MS = 30_000;
const LABEL = 'msrp.map';

/** Runs `docker`, for as long as it takes when no limit is given. */
export type RunDocker = (args: readonly string[], limitMs?: number) => Promise<string>;
/** Runs a tool of the image, with one folder as `/data`. */
export type RunTool = (dir: string, args: readonly string[]) => Promise<string>;

export const runDocker: RunDocker = async (args, limitMs = 0) => {
  const limits = { maxBuffer: 256 * 1024 * 1024, timeout: limitMs, killSignal: 'SIGKILL' } as const;
  return (await promisify(execFile)('docker', [...args], limits)).stdout;
};

/** For the command, which a person runs and watches. */
export const commandTool =
  (run: RunDocker = runDocker): RunTool =>
  (dir, args) =>
    run(['run', '--rm', '--network', 'none', '-v', `${dir}:/data`, IMAGE, ...args]);

/** Tells the containers of one installation from those of another on the same computer. */
export const instanceOf = (updatesFolder: string) =>
  createHash('sha256').update(resolve(updatesFolder)).digest('hex').slice(0, 16);

export interface ContainerOptions {
  readonly updateId: string;
  readonly instance: string;
  readonly uid: number;
}

/** A publication runs without anybody near, so its containers are limited and can be found. */
export const containerArguments = (
  { updateId, instance, uid }: ContainerOptions,
  number: number,
  dir: string,
) => [
  ...['run', '--rm', '--pull', 'never', '--network', 'none'],
  ...['--name', `msrp-map-${updateId}-${number}`, '--label', `${LABEL}=${instance}`],
  ...['--memory', '4g', '--memory-swap', '4g', '--pids-limit', '256'],
  ...['--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '--user', String(uid)],
  ...['-v', `${dir}:/data`, IMAGE],
];

export function publicationTool(options: ContainerOptions, run: RunDocker = runDocker): RunTool {
  let number = 0;
  return async (dir, args) => {
    number += 1;
    const own = containerArguments(options, number, dir);
    try {
      return await run([...own, ...args], CONTAINER_LIMIT_MS);
    } catch {
      // At the limit only the client was ended. The container goes on without it.
      await run(['rm', '-f', own[own.indexOf('--name') + 1]!], SHORT_MS).catch(() => undefined);
      throw new UpdateFailure('PUBLISH_UNAVAILABLE');
    }
  };
}

/** What a job that was killed left running. Only containers of this installation. */
export async function removeLeftovers(instance: string, run: RunDocker = runDocker): Promise<void> {
  const found = await run(['ps', '-aq', '--filter', `label=${LABEL}=${instance}`], SHORT_MS);
  const ids = found.split(/\s+/).filter((id) => id !== '');
  if (ids.length > 0) await run(['rm', '-f', ...ids], SHORT_MS);
}

/** Fails when Docker does not answer or the image was never built. */
export async function checkImage(run: RunDocker = runDocker): Promise<void> {
  await run(['image', 'inspect', '--format', '{{.Id}}', IMAGE], SHORT_MS);
}
