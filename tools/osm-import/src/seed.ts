import { requireEnv } from '@msrp/service-kit';
import {
  SECOND_TEST_CITY,
  TEST_CITY,
  testCityElements,
} from 'geo-service/map-import/domain/test-city';
import {
  ensureImported,
  importCity,
  publishedState,
  withDatabase,
} from 'geo-service/map-import/import-city';

const cities = [{ city: TEST_CITY, firstId: 1 }];
if (process.env.SEED_SECOND_CITY === 'true') {
  cities.push({ city: SECOND_TEST_CITY, firstId: 100_001 });
}

await withDatabase(requireEnv('GEO_DATABASE_URL'), async (db) => {
  for (const { city, firstId } of cities) {
    await ensureImported(city, await publishedState(db, city.id), {
      repeat: 'pnpm db:seed',
      work: async () => {
        await importCity(db, city, testCityElements(firstId), {
          ...{ publish: true, decidedOn: undefined },
        });
      },
    });
  }
});
