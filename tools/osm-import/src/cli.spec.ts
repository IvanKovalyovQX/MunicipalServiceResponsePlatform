import { afterEach, expect, test, vi } from 'vitest';
import type { RenewalOptions } from 'geo-service/map-import/renewal';

const border = { districtId: 'east', name: { uk: 'Східний', en: 'Eastern' }, rings: [] };
const db = {};
const readKeptBorders = vi.fn(() => Promise.resolve([border]));
const renewPanelCities = vi.fn<(options: RenewalOptions) => Promise<void>>(() => Promise.resolve());
const outdatedPanelCity = vi.fn((_db: unknown, id: string) =>
  Promise.resolve(id === 'renewed' ? null : { id }),
);
vi.mock('geo-service/map-import/kept-districts', () => ({ readKeptBorders }));
vi.mock('geo-service/map-import/renewal', () => ({
  ...{ renewPanelCities, outdatedPanelCity, outdatedPanelCities: vi.fn() },
}));
vi.mock('geo-service/map-import/import-city', () => ({
  ...{ cacheDir: vi.fn(), importCity: vi.fn(), newestRelease: vi.fn() },
  withDatabase: (_url: string, work: (client: object) => Promise<unknown>) => work(db),
}));

const argv = process.argv;
afterEach(() => {
  process.argv = argv;
  vi.unstubAllEnvs();
});

test('stage3-boundary-publish AC-08 (what the command hands over only) ADM-02 ADM-04 G-12: a renewal knows the kept borders of each city', async () => {
  process.argv = ['node', 'cli.ts', '--panel-cities'];
  vi.stubEnv('GEO_DATABASE_URL', 'postgres://nowhere.invalid/geo');
  await import('./cli.ts');
  const { find } = renewPanelCities.mock.calls[0]![0];
  expect(await find('city-a')).toEqual({ id: 'city-a', keptBorders: [border] });
  expect(readKeptBorders).toHaveBeenCalledWith(db, 'city-a');
  expect(await find('renewed')).toBeNull();
});
