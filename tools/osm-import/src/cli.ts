import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { requireEnv } from '@msrp/service-kit';
import type { CityConfig } from 'geo-service/map-import/domain/city';
import {
  cacheDir,
  ensureImported,
  importCity,
  publishedState,
  withDatabase,
} from 'geo-service/map-import/import-city';
import { downloadCity } from 'geo-service/map-import/overpass';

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
  const work = async () => {
    const url = requireEnv('OVERPASS_URL');
    const elements = await downloadCity(city, {
      url,
      cacheDir: cacheDir(name),
      refresh: values.refresh,
    });
    await importCity(db, city, elements, { publish: values.publish });
  };
  if (values['if-missing']) {
    const repeat = `pnpm map:import ${name} --publish`;
    await ensureImported(city, await publishedState(db, city.id), { repeat, work });
    return;
  }
  console.log(`Importing ${city.name.en}`);
  await work();
});
