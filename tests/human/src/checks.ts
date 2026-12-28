/* What has to be there before anything is started. Nothing is downloaded or pulled. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkDocker, checkMapFiles } from 'perf-tests/speed/checks.ts';
import { run, type Machine } from './machine.ts';
import { TEST_PORTS } from './state.ts';
import { FOLDER, hasOurName, ownPrograms, REPOSITORY } from './system.ts';

export interface Places {
  readonly folder?: string;
  readonly map?: string;
  readonly openssl?: () => Promise<unknown>;
}
/** The reason why `start` must not begin, or nothing. */
export async function reasonNotToStart(
  machine: Machine,
  {
    folder = FOLDER,
    map = join(REPOSITORY, '.cache/osm/kyiv'),
    openssl = () => run('openssl', ['version']),
  }: Places = {},
): Promise<string | undefined> {
  const isAsked = await machine.docker('version', '--format', '{{.Server.Version}}').then(
    () => true,
    () => false,
  );
  if (!isAsked) return 'Docker does not answer. Start Docker Desktop';
  const containers = (await machine.docker('ps', '-a', '--format', '{{.Names}}')).split('\n');
  const programs = ownPrograms(await machine.programs(), folder);
  const isOther = programs.some(({ pid }) => pid !== process.pid);
  if (containers.some(hasOurName) || existsSync(folder) || isOther) {
    return 'a system is there already, or something of one. `pnpm try:system state` shows it, `pnpm try:system remove` removes it';
  }
  for (const port of TEST_PORTS) {
    if (await machine.listens(port)) return `port ${port} is in use: a test run is going on`;
  }
  const missing = await checkMapFiles(map);
  if (missing[0]) return missing[0];
  const isOpenssl = await openssl().then(
    () => true,
    () => false,
  );
  if (!isOpenssl) return 'openssl is missing';
  return (await checkDocker((...args) => machine.docker(...args)))[0];
}
