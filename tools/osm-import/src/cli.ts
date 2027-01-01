import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { requireEnv } from '@msrp/service-kit';
import type { CityConfig } from 'geo-service/map-import/domain/city';
import { runCommand } from 'geo-service/map-import/command';
import {
  cacheDir,
  importCity,
  newestRelease,
  withDatabase,
} from 'geo-service/map-import/import-city';

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    publish: { type: 'boolean', default: false },
    refresh: { type: 'boolean', default: false },
    'if-missing': { type: 'boolean', default: false },
  },
});
const name = positionals[0] ?? '';
if (!/^[a-z-]+$/.test(name)) {
  console.error('Usage: pnpm map:import <city> [--publish] [--refresh] [--if-missing]');
  process.exit(1);
}
/** Tests import a small city of their own. */
const cities = process.env.OSM_CITIES_DIR ?? fileURLToPath(new URL('../cities', import.meta.url));
const configFile = `${cities}/${name}.json`;
const city = JSON.parse(await readFile(configFile, 'utf8')) as CityConfig;

await withDatabase(requireEnv('GEO_DATABASE_URL'), async (db) => {
  const release = await newestRelease(db, city.id);
  await runCommand({
    ...{ city, name, folder: cacheDir(name), url: requireEnv('OVERPASS_URL') },
    flags: {
      ...{ publish: values.publish, refresh: values.refresh },
      ifMissing: values['if-missing'],
    },
    release,
    importCity: (elements, origin) =>
      importCity(db, city, elements, {
        ...{ publish: values.publish, downloadName: name, origin },
        decidedOn: release?.id ?? null,
      }),
  });
});
