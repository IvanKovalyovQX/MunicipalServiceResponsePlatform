import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { requireEnv } from '@msrp/service-kit';
import type { CityConfig } from './domain/city.ts';
import { cacheDir, importCity, isPublished, withDatabase } from './import-city.ts';
import { downloadCity } from './overpass.ts';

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
const configFile = new URL(`../cities/${name}.json`, import.meta.url);
const city = JSON.parse(await readFile(configFile, 'utf8')) as CityConfig;

await withDatabase(requireEnv('GEO_DATABASE_URL'), async (db) => {
  if (values['if-missing'] && (await isPublished(db, city.id))) {
    console.log(`${city.name.en} is already published`);
    return;
  }
  console.log(`Importing ${city.name.en}`);
  const url = requireEnv('OVERPASS_URL');
  const elements = await downloadCity(city, {
    url,
    cacheDir: cacheDir(name),
    refresh: values.refresh,
  });
  await importCity(db, city, elements, { publish: values.publish });
});
