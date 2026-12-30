import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { DataF } from './statistics.ts';
import type { Side, SystemWorld } from './system.ts';
import { assertOwnTargets } from './targets.ts';

/** The last commit whose backups have six databases. It must be in the clone of the repository. */
const OLD_COMMIT = '8b7106d';
const REPOSITORY = fileURLToPath(new URL('../../../..', import.meta.url));
const MAKE_F = 'test/support/old-tree/make-f.ts';
const run = promisify(execFile);

/**
 * The code of that commit with its dependencies, in the folder of this run. Its migrations, its
 * test data and its tool make a backup that later changes of ours cannot reach. Returns the package
 * of its tool.
 */
export async function oldTool(world: SystemWorld): Promise<string> {
  const tree = join(world.folder, 'old-code');
  await mkdir(tree);
  const archive = join(world.folder, 'old-code.tar');
  await run('git', ['archive', '-o', archive, OLD_COMMIT], { cwd: REPOSITORY });
  await run('tar', ['-xf', archive, '-C', tree]);
  const install = ['install', '--frozen-lockfile', '--prefer-offline', '--filter', 'backup...'];
  await run('pnpm', install, { cwd: tree, maxBuffer: 64 * 1024 * 1024 });
  const tool = join(tree, 'tools/backup');
  await cp(join(REPOSITORY, 'tools/backup', MAKE_F), join(tool, MAKE_F));
  return tool;
}

/** Fills the system with "F" by the old code only. Every address that it gets is of this run. */
export async function makeOldF(tool: string, { env }: Side, world: SystemWorld): Promise<DataF> {
  assertOwnTargets(env, world.ports);
  const child = spawn(process.execPath, ['--import', 'tsx', MAKE_F], {
    cwd: tool,
    env: { PATH: process.env.PATH, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let [output, errors] = ['', ''];
  child.stdout.setEncoding('utf8').on('data', (text: string) => (output += text));
  child.stderr.setEncoding('utf8').on('data', (text: string) => (errors += text));
  const [code] = (await once(child, 'close')) as [number | null];
  if (code !== 0) throw new Error(`The old code ended with ${code}: ${errors}`);
  return JSON.parse(output.trim().split('\n').at(-1) ?? '') as DataF;
}
