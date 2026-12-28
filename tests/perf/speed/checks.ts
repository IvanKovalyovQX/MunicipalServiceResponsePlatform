/* What has to be there before anything is started. Nothing is downloaded or pulled. */
import { existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { docker, PREFIX } from 'backup/test/support/containers.ts';
import { parse } from 'yaml';
import { DISTRICTS } from './judge.ts';
import { compareWithContract } from './reads.ts';

export const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url));
const TOOLS = ['msrp-tippecanoe', 'msrp-media-tools'];
const FREE_KB = 5 * 1024 * 1024;

const yaml = async <T>(path: string) => parse(await readFile(join(REPOSITORY, path), 'utf8')) as T;
interface Compose {
  readonly services: Readonly<
    Record<string, { readonly image?: string; readonly command?: string }>
  >;
}
export const compose = () => yaml<Compose>('infra/compose/docker-compose.yml');

/** The database settings of the compose file, so that the measured database has the same. */
export async function databaseSettings(): Promise<string[]> {
  const command = (await compose()).services.postgres?.command ?? '';
  return [...command.matchAll(/-c (\S+)/g)].map(([, setting = '']) => setting);
}

export async function checkContract(): Promise<string[]> {
  const { paths } = await yaml<{ paths: Record<string, object> }>(
    'packages/contracts/openapi/api.yaml',
  );
  return compareWithContract(paths);
}

/** The first file that an import would have to download. */
export async function checkMapFiles(folder: string): Promise<string[]> {
  const isThere = (name: string) =>
    stat(join(folder, name)).then(
      ({ size }) => size > 0,
      () => false,
    );
  const missing = (name: string) => [`the map file ${name} is missing in .cache/osm/kyiv`];
  for (const name of ['areas.json', 'districts.json', 'streets.json']) {
    if (!(await isThere(name))) return missing(name);
  }
  const { elements } = JSON.parse(await readFile(join(folder, 'districts.json'), 'utf8')) as {
    elements: { type: string; id: number; tags?: Record<string, string> }[];
  };
  const districts = elements.filter(({ type, tags }) => type === 'relation' && tags?.admin_level);
  if (districts.length < DISTRICTS) return [`districts.json has ${districts.length} districts`];
  for (const { id } of districts) {
    if (!(await isThere(`buildings-${id}.json`))) return missing(`buildings-${id}.json`);
  }
  return [];
}

export async function checkDocker(ask = docker): Promise<string[]> {
  const running = await ask('ps', '--format', '{{.Names}}');
  const other = running
    .split('\n')
    .find((name) => name.startsWith(PREFIX) || name.startsWith('msrp-test-clamav-'));
  if (other) return [`another disposable system is running: ${other}`];
  const own = Object.values((await compose()).services).flatMap(({ image }) => image ?? []);
  for (const image of [...own, ...TOOLS]) {
    const isThere = await ask('image', 'inspect', '-f', '{{.Id}}', image).catch(() => '');
    if (!isThere) return [`the image ${image} is missing. Run pnpm infra:up once`];
  }
  // The only container before the checks have passed. It removes itself.
  const table = await ask(
    ...['run', '--rm', '--network', 'none', '--entrypoint', 'df', 'msrp-tippecanoe', '-Pk', '/'],
  );
  const free = Number(table.split('\n').at(-1)?.trim().split(/\s+/)[3]);
  return free >= FREE_KB ? [] : ['Docker has less than 5 GB of free space'];
}

/** One after another: the container of the last check starts only when all others have passed. */
export async function checkAll(): Promise<string[]> {
  const steps = [
    checkContract,
    () => checkMapFiles(join(REPOSITORY, '.cache/osm/kyiv')),
    () =>
      Promise.resolve(
        existsSync(chromium.executablePath())
          ? []
          : ['Chromium is missing. Run pnpm --filter perf-tests exec playwright install chromium'],
      ),
    () => checkDocker(),
  ];
  for (const step of steps) {
    const reasons = await step();
    if (reasons.length > 0) return reasons;
  }
  return [];
}
