import { correlationMiddleware, describeError, ProblemFilter, type Clock } from '@msrp/service-kit';
import {
  Module,
  type INestApplication,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DELIVERY_STORE, HealthController } from './api/health.controller.ts';
import { consoleLog, type Log } from './application/log.ts';
import { receiveEvent } from './application/receive-event.ts';
import { Sender } from './application/sender.ts';
import { EventConsumer } from './infrastructure/event-consumer.ts';
import { IdentityClient, type IdentityOptions } from './infrastructure/identity-client.ts';
import { createPool, PostgresDeliveryStore } from './infrastructure/postgres-delivery-store.ts';
import { SmtpMailer, type SmtpOptions } from './infrastructure/smtp-mailer.ts';

@Module({})
class NotificationModule {}

export interface NotificationAppOptions {
  readonly databaseUrl: string;
  readonly rabbitmqUrl: string;
  readonly smtp: SmtpOptions;
  readonly identity: IdentityOptions;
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
  const pool = createPool(options.databaseUrl, (error) =>
    log('error', 'database connection lost', { error: describeError(error) }),
  );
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
  const lifecycle: OnApplicationBootstrap & OnApplicationShutdown = {
    onApplicationBootstrap() {
      sender.start();
      consumer.start();
    },
    async onApplicationShutdown() {
      await Promise.all([consumer.stop(), sender.stop()]);
      await pool.end();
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
