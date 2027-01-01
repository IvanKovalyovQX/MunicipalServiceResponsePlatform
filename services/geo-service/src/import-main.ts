import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { requireEnv, systemClock } from '@msrp/service-kit';
import { openImportPool } from './infrastructure/pools.ts';
import { instanceOf, removeLeftovers } from './map-import/containers.ts';
import { removeDownloads, startJob } from './map-import/job-process.ts';
import { moveDownloads } from './map-import/saved-data.ts';
import { Supervisor } from './map-import/supervisor.ts';
import { PostgresUpdateQueue } from './map-import/update-queue.ts';
import { readImportSettings } from './settings.ts';

/** The second process of geo-service. It prepares and publishes map updates of the panel. */
requireEnv('OVERPASS_URL');
const settings = readImportSettings(
  fileURLToPath(new URL('../../../.cache/osm/updates', import.meta.url)),
);
/** The downloads that the import command reads. */
const saved = fileURLToPath(new URL('../../../.cache/osm', import.meta.url));
const pool = openImportPool(requireEnv('GEO_DATABASE_URL'));
const queue = new PostgresUpdateQueue(pool);
const supervisor = new Supervisor({
  queue,
  start: (update) => startJob(update, `${settings.folder}/${update.id}`),
  // A published download is moved before the rest is removed.
  cleanUp: async (kept) => {
    const left = await moveDownloads({
      ...{ downloads: settings.folder, saved },
      newestOf: (cityId) => queue.newestRelease(cityId),
    });
    await removeDownloads(settings.folder, [...kept, ...left]);
  },
  removeContainers: () => removeLeftovers(instanceOf(settings.folder)),
  clock: systemClock,
});

const stopping = new AbortController();
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => stopping.abort());

while (!stopping.signal.aborted) {
  await supervisor.poll();
  await pause(settings.pollMs, undefined, { signal: stopping.signal }).catch(() => undefined);
}
await supervisor.stop();
await pool.end();
