/* Programs that go on when `start` has ended. */
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertOwnTargets, type Env } from 'backup/test/support/targets.ts';
import { until } from 'backup/test/support/containers.ts';
import { PUBLIC_HOSTS } from './settings.ts';
import { FOLDER, REPOSITORY, titleOf } from './system.ts';

export interface Kept {
  readonly name: string;
  /** Inside the repository. */
  readonly folder: string;
  readonly file: string;
  readonly args?: readonly string[];
  readonly env: Env;
  readonly isReady: () => Promise<boolean>;
}
/** Nothing else of the caller reaches a program. */
const surroundings = (dockerHost: string): Env => ({
  ...{ PATH: process.env.PATH, LANG: process.env.LANG, DOCKER_HOST: dockerHost },
  ...{ HOME: join(FOLDER, 'home'), TMPDIR: join(FOLDER, 'tmp') },
});

/** The folder is gone when a person reads the message. */
const lastLines = (name: string) =>
  readFileSync(join(FOLDER, 'logs', `${name}.log`), 'utf8')
    .trim()
    .split('\n')
    .slice(-12)
    .join('\n');

export async function keep(it: Kept, ports: ReadonlySet<number>, dockerHost: string) {
  assertOwnTargets(it.env, ports, PUBLIC_HOSTS);
  for (const name of ['logs', 'home', 'tmp']) mkdirSync(join(FOLDER, name), { recursive: true });
  const log = openSync(join(FOLDER, 'logs', `${it.name}.log`), 'a', 0o600);
  const args = [`--title=${titleOf(it.name)}`, '--import', 'tsx', it.file, ...(it.args ?? [])];
  const child = spawn(process.execPath, args, {
    ...{ cwd: join(REPOSITORY, it.folder), detached: true, stdio: ['ignore', log, log] },
    env: { ...surroundings(dockerHost), ...it.env },
  });
  closeSync(log);
  child.unref();
  let failure: string | undefined;
  child.on('error', () => (failure = 'did not start'));
  child.on('exit', (code) => (failure = `ended with ${code}`));
  await until(
    `${it.name} to be ready`,
    () => {
      if (failure) throw new Error(`${it.name} ${failure}:\n${lastLines(it.name)}`);
      return it.isReady().catch(() => false);
    },
    60_000,
  );
}
