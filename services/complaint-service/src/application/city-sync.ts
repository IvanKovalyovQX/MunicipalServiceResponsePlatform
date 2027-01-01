import type { ComplaintStore } from './complaint-store.ts';
import type { Geo } from './ports.ts';

const LIMIT_MS = 10_000;

/** Which cities the public may see, and the time zone of each city. When geo-service does not answer, nothing changes. */
export async function syncCities(
  geo: Pick<Geo, 'allCities'>,
  store: Pick<ComplaintStore, 'saveCities'>,
): Promise<void> {
  await store.saveCities(await geo.allCities(LIMIT_MS));
}
