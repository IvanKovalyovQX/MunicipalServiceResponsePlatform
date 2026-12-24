import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { EVENT_EXCHANGE, NOTIFICATION_QUEUE, type DomainEvent } from '@msrp/contracts/events';
import type { Notice } from '@msrp/contracts/internal';
import { createVirtualHost, type VirtualHost } from '@msrp/test-kit';
import type { INestApplication } from '@nestjs/common';
import { connect, type ChannelModel, type ConfirmChannel } from 'amqplib';
import pg from 'pg';
import { afterAll, beforeAll, expect, vi } from 'vitest';
import { createNotificationApp, type NotificationAppOptions } from '../../src/app.ts';
import { assertTopology } from '../../src/infrastructure/event-consumer.ts';
import { migrateNotificationDatabase } from '../../src/infrastructure/migrate.ts';
import { databaseUrl, smtpTarget, startDatabase, uniqueAddress } from './environment.ts';
import { CITIZEN, IdentityStub, PORTAL, TOKEN } from './identity-stub.ts';

export const START = new Date('2026-12-24T12:00:00Z');
export const SECOND = 1_000;
export const HOUR = 3_600_000;

export class FakeClock {
  #now = START.getTime();
  now(): Date {
    return new Date(this.#now);
  }
  advance(ms: number): void {
    this.#now += ms;
  }
}

export interface Row {
  readonly status: string;
  readonly attempts: number;
  readonly last_error_code: string | null;
}

/** Everything a spec file needs. Call once per file; it cleans up after the file. */
export function useNotificationSuite() {
  const identity = new IdentityStub();
  const apps = new Set<INestApplication>();
  /** Every line the service prints. */
  const output: string[] = [];
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      output.push(args.map(String).join(' '));
    }),
  );
  let db: pg.Pool;
  let vhost: VirtualHost;
  let connection: ChannelModel;
  let channel: ConfirmChannel;

  beforeAll(async () => {
    // An interrupted earlier run can leave the database closed.
    await startDatabase();
    await migrateNotificationDatabase(databaseUrl);
    db = new pg.Pool({ connectionString: databaseUrl, max: 2 });
    db.on('error', () => undefined);
    await db.query('TRUNCATE delivery');
    vhost = await createVirtualHost('notification');
    connection = await connect(vhost.url());
    channel = await connection.createConfirmChannel();
    await assertTopology(channel);
    await identity.start();
  });
  afterAll(async () => {
    await Promise.all([...apps].map((app) => app.close()));
    await identity.stop();
    await connection.close();
    await vhost.remove();
    await db.end();
    for (const spy of spies) spy.mockRestore();
  });

  const envelope = () => ({
    eventId: randomUUID(),
    correlationId: randomUUID(),
    occurredAt: START.toISOString(),
  });

  return {
    identity,
    output,
    get channel() {
      return channel;
    },
    get vhost() {
      return vhost;
    },
    get db() {
      return db;
    },

    async publish(event: DomainEvent): Promise<void> {
      channel.publish(EVENT_EXCHANGE, event.type, Buffer.from(JSON.stringify(event)), {
        persistent: true,
      });
      await channel.waitForConfirms();
    },

    /** Starts the whole service in this process. */
    async start(options: Partial<NotificationAppOptions> = {}): Promise<INestApplication> {
      const app = await createNotificationApp({
        databaseUrl,
        rabbitmqUrl: vhost.url(),
        smtp: {
          url: `smtp://${smtpTarget.host}:${smtpTarget.port}`,
          from: 'MSRP <no-reply@msrp.example>',
          timeoutMs: 2_000,
        },
        identity: {
          baseUrl: identity.url,
          token: TOKEN,
          linkOrigins: [CITIZEN, PORTAL],
          timeoutMs: 2_000,
        },
        clock: new FakeClock(),
        pollMs: 25,
        reconnectSeconds: 0.2,
        ...options,
      });
      apps.add(app);
      await app.init();
      return app;
    },
    async stop(app: INestApplication): Promise<void> {
      apps.delete(app);
      await app.close();
    },

    /** An email confirmation request known to identity-service, with a unique recipient. */
    confirmation(name: string) {
      const recipient = uniqueAddress(name);
      const emailRequestId = randomUUID();
      const link = `${CITIZEN}/confirm-email#t=${emailRequestId}.${randomUUID()}`;
      const notice: Notice = {
        template: 'email-confirmation',
        recipient,
        locale: 'uk',
        links: { primary: link },
        linkValidHours: 24,
      };
      identity.emailRequest(emailRequestId, { status: 200, body: notice });
      const event: DomainEvent = {
        ...envelope(),
        type: 'identity.email-requested.v1',
        data: { emailRequestId, kind: 'email-confirmation' },
      };
      return { recipient, link, notice, emailRequestId, event };
    },
    /** A decision known to identity-service. With a reason it is a rejection. */
    decision(name: string, locale: Notice['locale'], reason?: string) {
      const recipient = uniqueAddress(name);
      const accessRequestId = randomUUID();
      const approved = reason === undefined;
      const link = approved
        ? `${PORTAL}/set-password#t=${accessRequestId}.${randomUUID()}`
        : `${PORTAL}/request-access`;
      identity.decision(accessRequestId, {
        status: 200,
        body: {
          template: approved ? 'staff-access-approved' : 'staff-access-rejected',
          recipient,
          locale,
          links: { primary: link },
          ...(approved ? { linkValidHours: 72 } : { reason }),
        },
      });
      const event: DomainEvent = {
        ...envelope(),
        type: 'staff.access-decided.v1',
        data: { accessRequestId, decision: approved ? 'APPROVED' : 'REJECTED' },
      };
      return { recipient, link, event };
    },

    async row(event: DomainEvent): Promise<Row | undefined> {
      const { rows } = await db.query<Row>(
        'SELECT status, attempts, last_error_code FROM delivery WHERE event_id = $1',
        [event.eventId],
      );
      return rows[0];
    },
    /** Waits until the row has these values. */
    async waitFor(event: DomainEvent, expected: Partial<Row>, timeout = 10_000): Promise<void> {
      await expect
        .poll(() => this.row(event).catch(() => undefined), { timeout, interval: 25 })
        .toMatchObject(expected);
    },
    async deadLetters(): Promise<number> {
      return (await channel.checkQueue(NOTIFICATION_QUEUE.deadLetterName)).messageCount;
    },
  };
}
