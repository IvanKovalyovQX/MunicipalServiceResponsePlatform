import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { TEST_CITY, testCityElements } from 'geo-service/map-import/domain/test-city';
import { buildTiles } from 'geo-service/map-import/tiles';
import { emptyTables, openTestDatabase, runImport } from './kit.ts';

const run = promisify(execFile);
const cache = fileURLToPath(new URL('../../../.cache/', import.meta.url));
let db: pg.Client;
let dir: string;
let archives: string[];

beforeAll(async () => {
  db = await openTestDatabase();
  await emptyTables(db);
  await runImport(db, testCityElements());
  // Docker can mount only the project folder on every system.
  await mkdir(cache, { recursive: true });
  dir = await mkdtemp(join(cache, 'tiles-test-'));
  const { files } = await buildTiles(db, TEST_CITY.id, 'release', dir);
  archives = [...files.values()].filter((file) => !file.endsWith('city.pmtiles'));
}, 60_000);
afterAll(async () => {
  await db.end();
  await rm(dir, { recursive: true, force: true });
});

interface Feature {
  properties: { id: string; area: number };
}
async function decode(file: string, zoom: number): Promise<Feature[]> {
  const mount = ['run', '--rm', '--network', 'none', '-v', `${dir}:/data`, 'msrp-tippecanoe'];
  const args = ['tippecanoe-decode', '-c', `-Z${zoom}`, `-z${zoom}`, basename(file)];
  const { stdout } = await run('docker', [...mount, ...args], { maxBuffer: 64 * 1024 * 1024 });
  return stdout
    .split('\n')
    .map((line) => line.trim().replace(/,$/, ''))
    .filter((line) => line.startsWith('{') && line.includes('"id"'))
    .map((line) => JSON.parse(line) as Feature);
}

test('AC-50: zoom 15 has every active object of the district', async () => {
  const found = (await Promise.all(archives.map((file) => decode(file, 15)))).flat();
  const { rows } = await db.query<{ id: string }>(
    `SELECT id FROM geo_object WHERE status = 'ACTIVE' ORDER BY id`,
  );
  expect([...new Set(found.map(({ properties }) => properties.id))].sort()).toEqual(
    rows.map(({ id }) => id),
  );
  expect(found.every(({ properties }) => properties.area > 0)).toBe(true);
});

test('AC-04: objects can be drawn from zoom 8', async () => {
  for (const file of archives) expect((await decode(file, 8)).length).toBeGreaterThan(0);
});
