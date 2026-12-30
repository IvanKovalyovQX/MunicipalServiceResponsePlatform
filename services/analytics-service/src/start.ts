import { ANALYTICS_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { correlationMiddleware, ProblemFilter, type Clock } from '@msrp/service-kit';
import { EventConsumer } from '@msrp/service-kit/events';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FACT_STORE, HealthController } from './api/health.controller.ts';
import { keepReading, toComplaintEvent } from './application/read-history.ts';
import { openPool } from './infrastructure/database.ts';
import { HttpHistory } from './infrastructure/http-history.ts';
import { PostgresFactStore } from './infrastructure/postgres-fact-store.ts';
import type { Settings } from './settings.ts';

const SERVICE = 'analytics-service';

@Module({})
class AnalyticsModule {}

/** Starts without the database, the broker and complaint-service, and waits for each of them. */
export async function startAnalyticsService(settings: Settings, clock: Clock) {
  const pool = openPool(settings.databaseUrl);
  const store = new PostgresFactStore(pool);
  const source = new HttpHistory(settings.complaintUrl, settings.complaintToken);
  const stopping = new AbortController();
  let reading: Promise<void> | undefined;
  const consumer = new EventConsumer({
    ...{ service: SERVICE, url: settings.rabbitUrl, queue: ANALYTICS_COMPLAINTS_QUEUE },
    receive: (event) => store.applyQueued(toComplaintEvent(event), clock.now()),
    // Only now: an event published before the queue was bound is in the history, and a later one is
    // in the queue. The other way round some would be in neither.
    onConsuming: () => {
      reading ??= keepReading({ source, store, clock }, stopping.signal);
    },
  });
  const app = await NestFactory.create(
    {
      module: AnalyticsModule,
      controllers: [HealthController],
      providers: [{ provide: FACT_STORE, useValue: store }],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware(SERVICE));
  app.useGlobalFilters(new ProblemFilter());
  try {
    await app.listen(settings.port);
  } catch (error) {
    await pool.end();
    throw error;
  }
  consumer.start();
  return {
    stop: async () => {
      stopping.abort();
      await Promise.all([app.close(), consumer.stop(), reading]);
      await pool.end();
    },
  };
}
