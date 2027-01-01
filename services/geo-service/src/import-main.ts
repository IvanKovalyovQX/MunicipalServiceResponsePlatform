import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { requireEnv, systemClock } from '@msrp/service-kit';
import { openImportPool } from './infrastructure/pools.ts';
import { removeDownloads, startJob } from './map-import/job-process.ts';
import { Supervisor } from './map-import/supervisor.ts';
import { PostgresUpdateQueue } from './map-import/update-queue.ts';
import { readImportSettings } from './settings.ts';

/** The second process of geo-service. It prepares map updates that the panel started. */
requireEnv('OVERPASS_URL');
const settings = readImportSettings(
  fileURLToPath(new URL('../../../.cache/osm/updates', import.meta.url)),
);
const pool = openImportPool(requireEnv('GEO_DATABASE_URL'));
const supervisor = new Supervisor({
  queue: new PostgresUpdateQueue(pool),
  start: (update) => startJob(update, `${settings.folder}/${update.id}`),
  cleanUp: (kept) => removeDownloads(settings.folder, kept),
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
