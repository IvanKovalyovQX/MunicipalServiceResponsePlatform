import { correlationMiddleware, describeError, ProblemFilter, type Clock } from '@msrp/service-kit';
import {
  Module,
  type INestApplication,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type Type,
} from '@nestjs/common';
import { EventConsumer as QueueConsumer } from '@msrp/service-kit/events';
import {
  NOTIFICATION_ACCOUNTS_QUEUE,
  NOTIFICATION_COMPLAINTS_QUEUE,
  NOTIFICATION_THRESHOLDS_QUEUE,
} from '@msrp/contracts/events';
import { NestFactory } from '@nestjs/core';
import { DELIVERY_STORE, HealthController } from './api/health.controller.ts';
import { consoleLog, type Log } from './application/log.ts';
import { ComplaintSender } from './application/complaint-sender.ts';
import {
  receiveAccountEvent,
  receiveComplaintEvent,
} from './application/receive-complaint-event.ts';
import { receiveEvent } from './application/receive-event.ts';
import { receiveThresholdEvent } from './application/receive-threshold-event.ts';
import { Sender } from './application/sender.ts';
import { ThresholdSender } from './application/threshold-sender.ts';
import { EventConsumer } from './infrastructure/event-consumer.ts';
import { ComplaintClient, ContactClient } from './infrastructure/complaint-clients.ts';
import type { InternalApi } from './infrastructure/internal-get.ts';
import { PostgresComplaintDeliveryStore } from './infrastructure/postgres-complaint-delivery-store.ts';
import { IdentityClient, type IdentityOptions } from './infrastructure/identity-client.ts';
import { createPool, PostgresDeliveryStore } from './infrastructure/postgres-delivery-store.ts';
import { PostgresThresholdStore } from './infrastructure/postgres-threshold-store.ts';
import { SmtpMailer, type SmtpOptions } from './infrastructure/smtp-mailer.ts';
import { ControllerClient, UnitClient } from './infrastructure/threshold-clients.ts';

@Module({})
class NotificationModule {}

export interface NotificationAppOptions {
  readonly databaseUrl: string;
  readonly rabbitmqUrl: string;
  readonly smtp: SmtpOptions;
  readonly identity: IdentityOptions;
  readonly complaints: InternalApi;
  readonly catalog: InternalApi;
  /** The origin that links in emails about complaints lead to. */
  readonly citizenWebUrl: string;
  /** The origin that links in emails to controllers lead to. */
  readonly servicePortalUrl: string;
  readonly clock: Clock;
  readonly log?: Log;
  readonly pollMs?: number;
  readonly reconnectSeconds?: number;
  /** Used only by the test entry point. */
  readonly testControllers?: readonly Type[];
}

/**
 * Consuming and sending start with the application and stop with it. Nothing here waits for the
 * database, broker, mail server or identity-service, so the process starts without them.
 */
export async function createNotificationApp(
  options: NotificationAppOptions,
): Promise<INestApplication> {
  const { clock, log = consoleLog } = options;
  const reportLoss = (error: Error) =>
    log('error', 'database connection lost', { error: describeError(error) });
  const pool = createPool(options.databaseUrl, reportLoss);
  const store = new PostgresDeliveryStore(pool);
  const sender = new Sender({
    store,
    notices: new IdentityClient(options.identity),
    mailer: new SmtpMailer(options.smtp),
    clock,
    log,
    pollMs: options.pollMs,
  });
  const consumer = new EventConsumer({
    url: options.rabbitmqUrl,
    receive: (content) => receiveEvent(content, store, clock),
    log,
    reconnectSeconds: options.reconnectSeconds,
  });
  // Emails about complaints have their own queues, workers and connections, so that no number of
  // them, and no slow answer about one, holds up a link that lives for an hour (spec 4.4).
  const complaintPool = createPool(options.databaseUrl, reportLoss);
  const complaintStore = new PostgresComplaintDeliveryStore(complaintPool);
  const complaintSender = new ComplaintSender({
    store: complaintStore,
    complaints: new ComplaintClient(options.complaints),
    contacts: new ContactClient(options.identity),
    mailer: new SmtpMailer(options.smtp),
    citizenWebUrl: options.citizenWebUrl,
    clock,
    log,
    pollMs: options.pollMs,
  });
  // On the pool of the complaint emails, which this fills: 7 workers and 3 consumers.
  const thresholdStore = new PostgresThresholdStore(complaintPool);
  const thresholdSender = new ThresholdSender({
    store: thresholdStore,
    controllers: new ControllerClient(options.identity),
    units: new UnitClient(options.catalog),
    mailer: new SmtpMailer(options.smtp),
    servicePortalUrl: options.servicePortalUrl,
    clock,
    log,
    pollMs: options.pollMs,
  });
  const queue = {
    service: 'notification-service',
    url: options.rabbitmqUrl,
    reconnectSeconds: options.reconnectSeconds,
  };
  const consumers = [
    new QueueConsumer({
      ...queue,
      queue: NOTIFICATION_COMPLAINTS_QUEUE,
      receive: (event) => receiveComplaintEvent(event, complaintStore, clock),
    }),
    new QueueConsumer({
      ...queue,
      queue: NOTIFICATION_ACCOUNTS_QUEUE,
      receive: (event) => receiveAccountEvent(event, complaintStore),
    }),
    new QueueConsumer({
      ...queue,
      queue: NOTIFICATION_THRESHOLDS_QUEUE,
      receive: (event) => receiveThresholdEvent(event, thresholdStore, clock),
    }),
  ];
  const lifecycle: OnApplicationBootstrap & OnApplicationShutdown = {
    onApplicationBootstrap() {
      sender.start();
      consumer.start();
      complaintSender.start();
      thresholdSender.start();
      for (const each of consumers) each.start();
    },
    async onApplicationShutdown() {
      await Promise.all([
        ...[consumer.stop(), sender.stop(), complaintSender.stop()],
        thresholdSender.stop(),
        ...consumers.map((each) => each.stop()),
      ]);
      await Promise.all([pool.end(), complaintPool.end()]);
    },
  };

  const app = await NestFactory.create(
    {
      module: NotificationModule,
      controllers: [HealthController, ...(options.testControllers ?? [])],
      providers: [
        { provide: DELIVERY_STORE, useValue: store },
        { provide: 'LIFECYCLE', useValue: lifecycle },
      ],
    },
    { logger: ['error', 'warn'] },
  );
  app.use(correlationMiddleware('notification-service'));
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
