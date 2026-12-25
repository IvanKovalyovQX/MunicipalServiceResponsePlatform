import type { ComplaintStore } from './complaint-store.ts';
import type { Geo } from './ports.ts';

const LIMIT_MS = 10_000;

/** Which cities the public may see. When geo-service does not answer, nothing changes. */
export async function syncCities(
  geo: Pick<Geo, 'publishedCities'>,
  store: Pick<ComplaintStore, 'savePublishedCities'>,
): Promise<void> {
  await store.savePublishedCities(await geo.publishedCities(LIMIT_MS));
}
