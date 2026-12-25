import { mkdir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MEDIA_QUEUE } from '@msrp/contracts/events';
import { readPublicKey, type Clock } from '@msrp/service-kit';
import { EventConsumer, OutboxRelay } from '@msrp/service-kit/events';
import { createMediaApp } from './app.ts';
import { ComplaintFiles } from './application/complaint-files.ts';
import { Discard } from './application/discard.ts';
import { Jobs } from './application/jobs.ts';
import { logError } from './application/log.ts';
import { receiveEvent } from './application/receive-event.ts';
import { Upkeep } from './application/upkeep.ts';
import { Uploads } from './application/uploads.ts';
import { removeFolder } from './application/work-folder.ts';
import { Background } from './infrastructure/background.ts';
import { ClamdScanner } from './infrastructure/clamd-scanner.ts';
import { ContainerMediaProcessor } from './infrastructure/container-media-processor.ts';
import { ContainerTools } from './infrastructure/container-tools.ts';
import { openPool } from './infrastructure/database.ts';
import { HttpCityLimits } from './infrastructure/http-city-limits.ts';
import { outboxStore } from './infrastructure/outbox.ts';
import { PostgresMediaStore } from './infrastructure/postgres-media-store.ts';
import { S3Storage } from './infrastructure/s3-storage.ts';
import type { Settings } from './settings.ts';

const POLL_SECONDS = 1;

/** Builds the service from its settings, without starting any regular work. */
export async function buildMediaService(settings: Settings, clock: Clock) {
  const instance = String(settings.port);
  const workFolder = join(tmpdir(), `msrp-media-${instance}`);
  const pool = openPool(settings.databaseUrl);
  const store = new PostgresMediaStore(pool, settings.leaseSeconds);
  const storage = new S3Storage(settings.storage);
  const discard = new Discard(storage);
  const shared = { store, storage, discard, clock };
  const tools = new ContainerTools({
    image: settings.toolsImage,
    instance,
    timeoutSeconds: settings.timeoutSeconds,
  });
  const jobs = new Jobs({
    ...shared,
    scanner: new ClamdScanner(settings.scanner),
    processor: new ContainerMediaProcessor(tools),
    workFolder,
    leaseSeconds: settings.leaseSeconds,
    retrySeconds: settings.retrySeconds,
  });
  const limits = new HttpCityLimits(settings.catalogUrl, settings.catalogToken);
  const app = await createMediaApp({
    uploads: new Uploads({ ...shared, limits }),
    files: new ComplaintFiles(shared),
    store,
    access: {
      gatewayToken: settings.gatewayToken,
      complaintToken: settings.complaintToken,
      assertionKey: readPublicKey(settings.assertionPublicKey),
      clock,
    },
  });
  const relay = new OutboxRelay({
    service: 'media-service',
    store: outboxStore(pool, clock),
    rabbitUrl: settings.rabbitUrl,
    // Step 5 adds the queue of complaint-service. Until then nobody needs these events.
    queues: [],
  });
  const consumer = new EventConsumer({
    service: 'media-service',
    url: settings.rabbitUrl,
    queue: MEDIA_QUEUE,
    receive: (event) => receiveEvent(event, shared),
  });
  const upkeep = new Upkeep(store, storage, discard, clock);
  return { app, pool, store, storage, jobs, upkeep, relay, consumer, tools, workFolder };
}

export async function startMediaService(settings: Settings, clock: Clock) {
  const service = await buildMediaService(settings, clock);
  const { app, pool, storage, jobs, upkeep, relay, consumer, tools, workFolder } = service;
  // First, because it fails when this instance runs already: its work must not be touched then.
  try {
    await app.listen(settings.port);
  } catch (error) {
    await pool.end();
    throw error;
  }
  // What a killed process of this instance left behind: containers first, they may still write.
  await tools
    .removeLeftovers()
    .catch((error: unknown) => logError('old containers not removed', error));
  // The folder itself stays: Docker Desktop does not see one that was deleted and made again.
  await mkdir(workFolder, { recursive: true, mode: 0o700 });
  for (const name of await readdir(workFolder)) {
    await removeFolder(join(workFolder, name)).catch((error: unknown) =>
      logError('old work files not removed', error),
    );
  }

  const background = new Background();
  await storage.prepare().catch((error: unknown) => logError('buckets not created yet', error));
  // Separate, so that a photo never waits for a video.
  background.every(POLL_SECONDS, 'photos', () => jobs.processNext('PHOTO'));
  background.every(POLL_SECONDS, 'videos', () => jobs.processNext('VIDEO'));
  background.every(settings.cleanupSeconds, 'cleanup', () => upkeep.cleanUp());
  background.every(settings.sweepSeconds, 'sweep', () => upkeep.sweep());
  relay.start();
  consumer.start();

  const stop = async () => {
    await app.close();
    jobs.stop();
    await Promise.all([background.stop(), consumer.stop(), relay.stop()]);
    await pool.end();
  };
  return { ...service, stop };
}
