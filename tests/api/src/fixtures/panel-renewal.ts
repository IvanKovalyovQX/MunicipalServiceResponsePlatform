import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MAP_DATA_VERSION } from 'geo-service/tiles';
import { MAP_UPDATES, stackEnv } from '../../stack/env.ts';
import { inGeo, type CommandResult } from './map-update.ts';
import { expect } from './test.ts';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** `pnpm map:import` with the cities of the panel, as an operator runs it. */
export function renew(...more: readonly string[]): Promise<CommandResult> {
  const env = { ...process.env, ...stackEnv() };
  // The settings of development, which the tests have read too, name the real server.
  if (new URL(env.OVERPASS_URL).hostname !== '127.0.0.1') throw new Error('Not the stand-in');
  const args = ['--filter', 'osm-import', 'start', '--panel-cities', ...more];
  return new Promise((resolve) => {
    execFile('pnpm', args, { cwd: ROOT, env }, (error, stdout, stderr) =>
      resolve({ code: error ? 1 : 0, output: `${stdout}\n${stderr}` }),
    );
  });
}

export interface Release {
  readonly id: string;
  readonly update_id: string | null;
  readonly data_version: number;
  readonly data_date: Date | null;
}
export const releasesOf = (cityId: string) =>
  inGeo<Release>(
    `SELECT id, update_id, data_version, data_date FROM map_release WHERE city_id = $1
     ORDER BY published_at DESC`,
    [cityId],
  );
export const newestOf = async (cityId: string) => (await releasesOf(cityId))[0]!;

async function setVersion(cityId: string, version: number): Promise<void> {
  const changed = await inGeo(
    `UPDATE map_release SET data_version = $2 WHERE id = (
       SELECT id FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1
     ) RETURNING id`,
    [cityId, version],
  );
  expect(changed).toHaveLength(1);
}
/** As if a new version needed newer data than that of the map. */
export const age = (cityId: string) => setVersion(cityId, 1);
export const unage = (cityId: string) => setVersion(cityId, MAP_DATA_VERSION);

/** What the command would renew, in the whole database of the tests. */
export const outdatedIds = async () =>
  (
    await inGeo<{ id: string }>(
      `SELECT c.id FROM city c JOIN LATERAL (
         SELECT update_id, data_version FROM map_release WHERE city_id = c.id
         ORDER BY published_at DESC LIMIT 1
       ) r ON true
       WHERE c.osm_download_name IS NULL AND r.update_id IS NOT NULL AND r.data_version < $1
       ORDER BY c.id`,
      [MAP_DATA_VERSION],
    )
  ).map(({ id }) => id);

/** The data of a city added in the panel lies beside that of the developer. */
export const savedOf = (cityId: string) => `${ROOT}.cache/osm/city-${cityId}`;
export async function filesOf(folder: string): Promise<Record<string, string>> {
  const names = (await readdir(folder)).toSorted();
  const read = async (name: string) => [name, await readFile(`${folder}/${name}`, 'utf8')] as const;
  return Object.fromEntries(await Promise.all(names.map(read)));
}
/** The import process moves the data after the publication has ended. */
export async function untilSaved(cityId: string): Promise<Record<string, string>> {
  const { id, update_id: updateId } = await newestOf(cityId);
  const files = async () => filesOf(savedOf(cityId)).catch((): Record<string, string> => ({}));
  await expect
    .poll(async () => (await files())['release.json'], { timeout: 30_000, intervals: [200] })
    .toBe(JSON.stringify({ cityId, releaseId: id }));
  const work = new URL(`${updateId}/`, MAP_UPDATES);
  await expect.poll(() => existsSync(work), { timeout: 30_000, intervals: [200] }).toBe(false);
  return files();
}

/** Only the folders of this city, when nothing moves into them any more. */
export async function removeSaved(cityId: string): Promise<void> {
  const [newest] = await releasesOf(cityId);
  if (newest?.update_id) {
    const mark = new URL(`${newest.update_id}/release.json`, MAP_UPDATES);
    await expect.poll(() => existsSync(mark), { timeout: 30_000, intervals: [200] }).toBe(false);
  }
  const saved = savedOf(cityId);
  for (const path of [
    ...[saved, `${saved}.next`, `${saved}.old`],
    `${ROOT}.cache/osm/tiles-${cityId}`,
  ]) {
    await rm(path, { recursive: true, force: true });
  }
}
