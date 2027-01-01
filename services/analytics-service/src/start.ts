import { ANALYTICS_COMPLAINTS_QUEUE, NOTIFICATION_THRESHOLDS_QUEUE } from '@msrp/contracts/events';
import { systemClock, type Clock } from '@msrp/service-kit';
import { EventConsumer, OutboxRelay } from '@msrp/service-kit/events';
import { createAnalyticsApp } from './app.ts';
import { keepCheckingThresholds, ThresholdCheck } from './application/check-thresholds.ts';
import { CityStructures } from './application/city-structure.ts';
import { CityZones } from './application/city-zones.ts';
import { Completeness } from './application/completeness.ts';
import { keepReading, toComplaintEvent } from './application/read-history.ts';
import { Summaries } from './application/summary.ts';
import { openPool } from './infrastructure/database.ts';
import { HttpCatalog } from './infrastructure/http-catalog.ts';
import { HttpCities } from './infrastructure/http-cities.ts';
import { HttpHistory } from './infrastructure/http-history.ts';
import { outboxStore } from './infrastructure/outbox.ts';
import { PostgresFactStore } from './infrastructure/postgres-fact-store.ts';
import { PostgresSummaryStore } from './infrastructure/postgres-summary-store.ts';
import { PostgresThresholdStore } from './infrastructure/postgres-threshold-store.ts';
import type { Settings } from './settings.ts';

/** Starts without the database, the broker and complaint-service, and waits for each of them. */
export async function startAnalyticsService(settings: Settings, clock: Clock) {
  const pool = openPool(settings.databaseUrl);
  const store = new PostgresFactStore(pool);
  const source = new HttpHistory(settings.complaintUrl, settings.complaintToken);
  const completeness = new Completeness(clock);
  const onRefused = completeness.noteRefused;
  const stopping = new AbortController();
  let reading: Promise<void> | undefined;
  let checking: Promise<void> | undefined;
  const consumer = new EventConsumer({
    ...{ service: 'analytics-service', url: settings.rabbitUrl, queue: ANALYTICS_COMPLAINTS_QUEUE },
    receive: (event) => store.applyQueued(toComplaintEvent(event), clock.now()),
    onRefused,
    // Only now: an event published before the queue was bound is in the history, and a later one is
    // in the queue. The other way round some would be in neither.
    onConsuming: () => {
      reading ??= keepReading({ source, store, clock, onRefused }, stopping.signal);
      checking ??= completeness.keepChecking(() => consumer.isDrained(), stopping.signal);
    },
  });
  const zones = new CityZones(new HttpCities(settings.geoUrl, settings.geoToken), clock);
  const catalog = new HttpCatalog(settings.catalogUrl, settings.catalogToken);
  const structures = new CityStructures(catalog, clock);
  const figures = new PostgresSummaryStore(pool);
  const thresholds = new PostgresThresholdStore(pool);
  const check = new ThresholdCheck(thresholds, structures, completeness, clock);
  const relay = new OutboxRelay({
    ...{ service: 'analytics-service', store: outboxStore(pool, clock) },
    // Declared here too: an event waits in it when notification-service has never run.
    ...{ rabbitUrl: settings.rabbitUrl, queues: [NOTIFICATION_THRESHOLDS_QUEUE] },
  });
  const app = await createAnalyticsApp({
    store,
    summaries: new Summaries(figures, zones, structures, completeness, clock),
    access: {
      ...{ gatewayToken: settings.gatewayToken, assertionKey: settings.assertionKey },
      clock: systemClock,
    },
  });
  try {
    await app.listen(settings.port);
  } catch (error) {
    await pool.end();
    throw error;
  }
  consumer.start();
  relay.start();
  const everyMs = settings.thresholdSeconds * 1_000;
  const watching = keepCheckingThresholds(check, everyMs, stopping.signal);
  return {
    stop: async () => {
      stopping.abort();
      await Promise.all([app.close(), consumer.stop(), relay.stop(), reading, checking, watching]);
      await pool.end();
    },
  };
}
