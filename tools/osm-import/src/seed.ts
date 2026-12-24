import { requireEnv } from '@msrp/service-kit';
import { TEST_CITY, testCityElements } from './domain/test-city.ts';
import { importCity, isPublished, withDatabase } from './import-city.ts';

await withDatabase(requireEnv('GEO_DATABASE_URL'), async (db) => {
  if (await isPublished(db, TEST_CITY.id)) {
    console.log('The test city is already seeded');
    return;
  }
  await importCity(db, TEST_CITY, testCityElements(), { publish: true });
});
