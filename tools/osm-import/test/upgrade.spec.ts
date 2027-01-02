import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { migrateGeoDatabase } from 'geo-service/migrate';
import pg from 'pg';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { TEST_CITY, testCityElements } from 'geo-service/map-import/domain/test-city';
import { cacheDir, importCity, publishedState } from 'geo-service/map-import/import-city';
import { testDatabaseUrl } from './kit.ts';

// Most tests here run whole imports as separate processes.
vi.setConfig({ testTimeout: 30_000 });

/** Used by this suite only. It is created again before every test. */
const DATABASE = 'geo_upgrade_test';
const url = new URL(testDatabaseUrl());
url.pathname = `/${DATABASE}`;
const CLOSED_PORT = 'http://127.0.0.1:1';
process.env.TILES_BUCKET = 'map-tiles-test';
const S3_ENDPOINT = process.env.S3_ENDPOINT!;
let db: pg.Client | undefined;

/** The database as the previous release leaves it, with this release installed over it. */
beforeEach(async () => {
  await db?.end();
  process.env.S3_ENDPOINT = S3_ENDPOINT;
  const admin = new pg.Client({ connectionString: testDatabaseUrl() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${DATABASE}`);
  await admin.end();
  const old = new pg.Client({ connectionString: url.href });
  await old.connect();
  await old.query(await readFile(new URL('fixtures/release-1.sql', import.meta.url), 'utf8'));
  await old.end();
  await migrateGeoDatabase(url.href);
  db = new pg.Client({ connectionString: url.href });
  await db.connect();
});
afterAll(() => db?.end());

const ids = async (query: string) =>
  (await db!.query<{ id: string }>(query)).rows.map(({ id }) => id);
const objects = (status: string) =>
  ids(`SELECT id FROM geo_object WHERE status = '${status}' ORDER BY id`);
const releases = () => ids('SELECT id FROM map_release ORDER BY published_at');

const run = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
/** `pnpm db:seed` as it is started for an installation. */
const seed = (extra: Record<string, string> = {}) =>
  run('./node_modules/.bin/tsx', ['src/seed.ts'], {
    cwd: root,
    env: { ...process.env, GEO_DATABASE_URL: url.href, SEED_SECOND_CITY: 'false', ...extra },
  });

test('AC-42: an update keeps every ID and deletes no row', async () => {
  const before = await objects('ACTIVE');
  const districts = await ids('SELECT id FROM district ORDER BY id');
  expect(await publishedState(db!, TEST_CITY.id)).toBe('OUTDATED');

  const { stdout } = await seed();
  expect(stdout).toContain('Test City: updating the published map, because');

  expect(await publishedState(db!, TEST_CITY.id)).toBe('CURRENT');
  expect(await ids('SELECT id FROM district ORDER BY id')).toEqual(districts);
  const active = await objects('ACTIVE');
  const all = [...active, ...(await objects('HIDDEN'))];
  expect(all).toEqual(expect.arrayContaining(before));
  // The new test city no longer has one square and one lane is elsewhere. Everything else stays.
  expect(before.filter((id) => active.includes(id)).length).toBeGreaterThanOrEqual(30);
  expect(
    await ids('SELECT id FROM geo_object WHERE status = $$ACTIVE$$ AND title IS NULL'),
  ).toEqual([]);
});

test('AC-43: the next start does not import again, and a repeated import changes nothing', async () => {
  await seed();
  const published = await releases();
  expect((await seed()).stdout).toContain('Test City: the published map is up to date');
  expect(await releases()).toEqual(published);

  const versions = 'SELECT xmin::text AS id FROM geo_object ORDER BY geo_object.id';
  const before = await ids(versions);
  await importCity(db!, TEST_CITY, testCityElements(), { publish: true, decidedOn: undefined });
  expect(await ids(versions)).toEqual(before);
});

test('AC-44, DF-20: a failed update warns, exits with success and keeps the old map', async () => {
  const [before, published] = [await objects('ACTIVE'), await releases()];
  const { stderr } = await seed({ S3_ENDPOINT: CLOSED_PORT });
  expect(stderr).toContain('WARNING: Test City was not updated');
  expect(stderr).toContain('pnpm db:seed');
  expect(await objects('ACTIVE')).toEqual(before);
  expect(await releases()).toEqual(published);
  expect(await publishedState(db!, TEST_CITY.id)).toBe('OUTDATED');

  await seed();
  expect(await publishedState(db!, TEST_CITY.id)).toBe('CURRENT');
});

test('AC-45: a requested import that fails is an error and keeps the published map', async () => {
  await seed();
  const [before, published] = [await objects('ACTIVE'), await releases()];
  process.env.S3_ENDPOINT = CLOSED_PORT;
  const elements = testCityElements().filter(({ tags }) => tags?.leisure !== 'park');
  await expect(
    importCity(db!, TEST_CITY, elements, { publish: true, decidedOn: undefined }),
  ).rejects.toThrow();
  expect(await objects('ACTIVE')).toEqual(before);
  expect(await releases()).toEqual(published);
});

test('AC-45: `pnpm map:import` ends with an error status when it cannot publish', async () => {
  await seed();
  const [before, published] = [await objects('ACTIVE'), await releases()];
  // Answers as Overpass does. All objects are in the first layer, and the park is missing.
  const elements = testCityElements().filter(({ tags }) => tags?.leisure !== 'park');
  let layers = 0;
  const overpass = createServer((_request, response) => {
    response.end(JSON.stringify({ elements: layers++ === 0 ? elements : [] }));
  });
  await new Promise<void>((resolve) => overpass.listen(0, '127.0.0.1', resolve));
  const cities = await mkdtemp(`${tmpdir()}/msrp-cities-`);
  try {
    await writeFile(`${cities}/upgrade-test.json`, JSON.stringify(TEST_CITY));
    const command = run(
      './node_modules/.bin/tsx',
      ['src/cli.ts', 'upgrade-test', '--publish', '--refresh'],
      {
        cwd: root,
        env: {
          ...process.env,
          GEO_DATABASE_URL: url.href,
          OSM_CITIES_DIR: cities,
          OVERPASS_URL: `http://127.0.0.1:${(overpass.address() as AddressInfo).port}`,
          S3_ENDPOINT: CLOSED_PORT,
        },
      },
    );
    await expect(command).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining('Importing Test City') as string,
      stderr: expect.stringContaining('ECONNREFUSED') as string,
    });
  } finally {
    overpass.close();
    await rm(cities, { recursive: true });
    await rm(cacheDir('upgrade-test'), { recursive: true, force: true });
  }
  expect(layers).toBeGreaterThan(1);
  expect(await objects('ACTIVE')).toEqual(before);
  expect(await releases()).toEqual(published);
});

test('DF-20: a first import that fails stops the start', async () => {
  await db!.query(
    'TRUNCATE city, district, geo_object, geo_object_source, map_release, boundary_draft, boundary_draft_district',
  );
  await expect(seed({ S3_ENDPOINT: CLOSED_PORT })).rejects.toMatchObject({ code: 1 });
});
