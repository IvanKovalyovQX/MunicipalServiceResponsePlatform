import { requireEnv } from '@msrp/service-kit';
import { SECOND_TEST_CITY, TEST_CITY, testCityElements } from './domain/test-city.ts';
import { importCity, isPublished, withDatabase } from './import-city.ts';

const cities = [{ city: TEST_CITY, firstId: 1 }];
if (process.env.SEED_SECOND_CITY === 'true') {
  cities.push({ city: SECOND_TEST_CITY, firstId: 100_001 });
}

await withDatabase(requireEnv('GEO_DATABASE_URL'), async (db) => {
  for (const { city, firstId } of cities) {
    if (await isPublished(db, city.id)) {
      console.log(`${city.name.en} is already seeded`);
      continue;
    }
    await importCity(db, city, testCityElements(firstId), { publish: true });
  }
});
