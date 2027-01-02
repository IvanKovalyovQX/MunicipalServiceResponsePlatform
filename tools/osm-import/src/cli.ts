import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { requireEnv } from '@msrp/service-kit';
import { readArguments, USAGE } from 'geo-service/map-import/arguments';
import { checkBoundary } from 'geo-service/map-import/boundary';
import { readKeptBorders } from 'geo-service/map-import/kept-districts';
import { runCommand } from 'geo-service/map-import/command';
import type { CityConfig } from 'geo-service/map-import/domain/city';
import {
  cacheDir,
  importCity,
  newestRelease,
  withDatabase,
} from 'geo-service/map-import/import-city';
import {
  outdatedPanelCities,
  outdatedPanelCity,
  renewPanelCities,
} from 'geo-service/map-import/renewal';
import { savedFolder } from 'geo-service/map-import/saved-data';

const wanted = readArguments(process.argv.slice(2));
if (!wanted) {
  console.error(USAGE);
  process.exit(1);
}
const database = requireEnv('GEO_DATABASE_URL');

if (wanted.kind === 'panel-cities') {
  await renewPanelCities({
    list: () => withDatabase(database, outdatedPanelCities),
    find: (cityId) =>
      withDatabase(database, async (db) => {
        const city = await outdatedPanelCity(db, cityId);
        return city && { ...city, keptBorders: await readKeptBorders(db, cityId) };
      }),
    folderOf: (cityId) => cacheDir(savedFolder(cityId, null)),
    importCity: (city, elements) =>
      withDatabase(database, async (db) => {
        const releaseId = await importCity(db, city, elements, {
          ...{ publish: true, origin: city.origin, decidedOn: city.releaseId },
          isUnattended: true,
        });
        if (!releaseId) throw new Error('Nothing was published');
        return releaseId;
      }),
  });
} else {
  const { name, flags } = wanted;
  /** Tests import a small city of their own. */
  const cities = process.env.OSM_CITIES_DIR ?? fileURLToPath(new URL('../cities', import.meta.url));
  const city = JSON.parse(await readFile(`${cities}/${name}.json`, 'utf8')) as CityConfig;
  await withDatabase(database, async (db) => {
    const release = await newestRelease(db, city.id);
    const keptBorders = await readKeptBorders(db, city.id);
    await runCommand({
      ...{
        city: { ...city, keptBorders },
        name,
        flags,
        release,
        folder: cacheDir(name),
        url: requireEnv('OVERPASS_URL'),
      },
      checkBoundary: () => checkBoundary(db, city),
      importCity: (elements, origin) =>
        importCity(db, city, elements, {
          ...{ publish: flags.publish, downloadName: name, origin },
          decidedOn: release?.id ?? null,
        }),
    });
  });
}
