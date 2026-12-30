import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { CreateBucketCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  ANALYTICS_COMPLAINTS_QUEUE,
  MEDIA_QUEUE,
  NOTIFICATION_QUEUE,
  type EventQueue,
} from '@msrp/contracts/events';
import { connect } from 'amqplib';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { MIGRATE } from '../src/adapters/migrations.ts';
import { DATABASES } from '../src/domain/databases.ts';
import { allRows, databasesOf, objectsOf, treeOf } from './support/compare.ts';
import { PREFIX, startPostgres, until, type PostgresContainer } from './support/containers.ts';
import type { RunOptions } from './support/run.ts';
import { World, type Case, type Target } from './support/world.ts';

let world: World;
let second: PostgresContainer;
let source: Case;
let set: string;
beforeAll(async () => {
  [world, second] = await Promise.all([
    World.create({ hasBroker: true }),
    startPostgres(`${PREFIX}${randomBytes(4).toString('hex')}-second`),
  ]);
  world.ports.add(second.port);
  source = await world.case();
  expect((await source.run('create')).code).toBe(0);
  expect((await source.run('check')).code).toBe(0);
  [set = ''] = await source.sets();
});
afterAll(() => Promise.all([world?.close(), second?.remove()]));

/** What a person does to the target. Returns what ends it again. */
type Arrange = (target: Target) => Promise<(() => Promise<unknown>) | void>;

const queue = async (
  target: Target,
  { name, arguments: args }: Pick<EventQueue, 'name' | 'arguments'>,
) => {
  const connection = await connect(world.broker.url(target.name));
  const channel = await connection.createConfirmChannel();
  await channel.assertQueue(name, { durable: true, arguments: args });
  return { connection, channel };
};
const message =
  (name: string, args: EventQueue['arguments']): Arrange =>
  async (target) => {
    const { connection, channel } = await queue(target, { name, arguments: args });
    channel.sendToQueue(name, Buffer.from('{}'), { persistent: true });
    await channel.waitForConfirms();
    await connection.close();
  };
const object =
  (kind: string): Arrange =>
  async ({ name }) => {
    await world.minio.s3.send(new CreateBucketCommand({ Bucket: `${name}-${kind}` }));
    const wanted = { Bucket: `${name}-${kind}`, Key: 'foreign', Body: 'x' };
    await world.minio.s3.send(new PutObjectCommand(wanted));
  };
const sql =
  (database: 'identity' | 'geo' | 'media' | 'analytics', text: string): Arrange =>
  async ({ data }) => {
    await data.sql(database, text);
  };

const NOT_EMPTY = (what: string) =>
  `Refused: the target is not empty (${what}). A restore needs an empty system: after pnpm infra:up only`;
const cases: [string, Arrange, (target: Target) => string][] = [
  [
    '(a) a database has a table',
    sql('identity', 'CREATE TABLE t (id int)'),
    (it) => NOT_EMPTY(`${it.name}_identity`),
  ],
  [
    'a database has only a view',
    sql('geo', 'CREATE VIEW v AS SELECT 1'),
    (it) => NOT_EMPTY(`${it.name}_geo`),
  ],
  [
    'a database has only a sequence',
    sql('media', 'CREATE SEQUENCE s'),
    (it) => NOT_EMPTY(`${it.name}_media`),
  ],
  [
    'one database is migrated and has no rows',
    async ({ data }) => MIGRATE.notification(data.urls.notification),
    (it) => NOT_EMPTY(`${it.name}_notification`),
  ],
  ['(b) the media bucket holds an object', object('media'), (it) => NOT_EMPTY(`${it.name}-media`)],
  ['the upload bucket holds an object', object('uploads'), (it) => NOT_EMPTY(`${it.name}-uploads`)],
  ['the map bucket holds an object', object('tiles'), (it) => NOT_EMPTY(`${it.name}-tiles`)],
  [
    '(c) something answers on the port of complaint-service',
    async ({ env }) => {
      const server = createServer((socket) => socket.end());
      await new Promise<void>((resolve) =>
        server.listen(Number(env.COMPLAINT_SERVICE_PORT), '127.0.0.1', resolve),
      );
      return () => new Promise((resolve) => server.close(resolve));
    },
    ({ env }) =>
      `Refused: the platform is running (port ${env.COMPLAINT_SERVICE_PORT}). Stop every service`,
  ],
  [
    'something answers only by IPv6',
    async ({ env }) => {
      const server = createServer((socket) => socket.end());
      await new Promise<void>((resolve) =>
        server.listen(Number(env.GEO_SERVICE_PORT), '::1', resolve),
      );
      return () => new Promise((resolve) => server.close(resolve));
    },
    ({ env }) =>
      `Refused: the platform is running (port ${env.GEO_SERVICE_PORT}). Stop every service`,
  ],
  [
    '(d) a connection to identity is open',
    async ({ data }) => {
      const client = new pg.Client({ connectionString: data.urls.identity });
      await client.connect();
      return () => client.end();
    },
    (it) =>
      `Refused: the platform is running (1 connections to ${it.name}_identity). Stop every service`,
  ],
  [
    'a consumer reads a queue',
    async (target) => {
      const { connection, channel } = await queue(target, NOTIFICATION_QUEUE);
      await channel.consume(NOTIFICATION_QUEUE.name, () => undefined);
      return () => connection.close();
    },
    () =>
      'Refused: the platform is running (1 consumers on notification.events). Stop every service',
  ],
  [
    '(e) media.events.dlq holds a message',
    message('media.events.dlq', MEDIA_QUEUE.deadLetterArguments),
    () =>
      'Refused: the queue media.events.dlq holds 1 messages. Empty the message broker as BACKUP.md says',
  ],
  [
    'notification.events holds a message',
    message(NOTIFICATION_QUEUE.name, NOTIFICATION_QUEUE.arguments),
    () =>
      'Refused: the queue notification.events holds 1 messages. Empty the message broker as BACKUP.md says',
  ],
  [
    'stage2-facts-backup AC-07 (a) analytics-service answers and reads its queue',
    async (target) => {
      const { connection, channel } = await queue(target, ANALYTICS_COMPLAINTS_QUEUE);
      await channel.consume(ANALYTICS_COMPLAINTS_QUEUE.name, () => undefined);
      const server = createServer((socket) => socket.end());
      await new Promise<void>((resolve) =>
        server.listen(Number(target.env.ANALYTICS_SERVICE_PORT), '127.0.0.1', resolve),
      );
      return async () => {
        await connection.close();
        await new Promise((resolve) => server.close(resolve));
      };
    },
    ({ env }) =>
      `Refused: the platform is running (1 consumers on analytics.complaints, port ${env.ANALYTICS_SERVICE_PORT}). Stop every service`,
  ],
  [
    'stage2-facts-backup AC-07 (b) analytics.complaints holds a message',
    message(ANALYTICS_COMPLAINTS_QUEUE.name, ANALYTICS_COMPLAINTS_QUEUE.arguments),
    () =>
      'Refused: the queue analytics.complaints holds 1 messages. Empty the message broker as BACKUP.md says',
  ],
  [
    'stage2-facts-backup AC-07 (c) analytics.complaints.dlq holds a message',
    message(
      ANALYTICS_COMPLAINTS_QUEUE.deadLetterName,
      ANALYTICS_COMPLAINTS_QUEUE.deadLetterArguments,
    ),
    () =>
      'Refused: the queue analytics.complaints.dlq holds 1 messages. Empty the message broker as BACKUP.md says',
  ],
  [
    'stage2-facts-backup AC-07 (d) a connection to analytics is open',
    async ({ data }) => {
      const client = new pg.Client({ connectionString: data.urls.analytics });
      await client.connect();
      return () => client.end();
    },
    (it) =>
      `Refused: the platform is running (1 connections to ${it.name}_analytics). Stop every service`,
  ],
  [
    'stage2-facts-backup AC-07 (e) analytics has a table',
    sql('analytics', 'CREATE TABLE t (id int)'),
    (it) => NOT_EMPTY(`${it.name}_analytics`),
  ],
];

/** Databases, buckets, queues and the backup folder. */
async function stateOf(target: Target) {
  const { s3 } = world.minio;
  const objects = [];
  for (const kind of ['media', 'uploads', 'tiles']) {
    objects.push(await objectsOf(s3, `${target.name}-${kind}`));
  }
  const databases = await databasesOf(world.postgres.url('postgres'));
  const rows = await allRows(target.data.urls);
  return JSON.stringify([objects, databases, rows, await treeOf(target.folder)]);
}

test.each(cases)(
  'AC-02 D-02: exit 2 and nothing changed when %s, and no option changes this',
  async (_, arrange, expected) => {
    const target = await world.target(source);
    const undo = await arrange(target);
    try {
      const before = await stateOf(target);
      for (const more of [[], ['--lost-2fa-key'], ['--force']]) {
        const { code, output } = await target.restore(set, {}, ...more);
        const wanted = more[0] === '--force' ? 'Usage:' : expected(target);
        expect(output).toContain(wanted);
        expect(output).not.toContain('Type the name');
        expect(code).toBe(2);
      }
      expect(await stateOf(target)).toBe(before);
    } finally {
      await undo?.();
    }
  },
);

const options: [string, RunOptions, string][] = [
  ['(f) another word is typed', { input: 'yes\n' }, 'Nothing was changed: the name does not match'],
  ['nothing is typed', { input: '' }, 'Nothing was changed: the name does not match'],
  [
    '(i) the message broker does not answer',
    { env: { RABBITMQ_URL: 'amqp://u:p@127.0.0.1:1/x' } },
    'RABBITMQ_URL: the message broker does not answer',
  ],
  [
    'the message broker is not set',
    { env: { RABBITMQ_URL: undefined } },
    'RABBITMQ_URL is not set',
  ],
  [
    'a port is not set',
    { env: { MEDIA_SERVICE_PORT: undefined } },
    'MEDIA_SERVICE_PORT is not set',
  ],
  [
    'the 2FA key is not in .env',
    { envFile: '' },
    'TOTP_ENCRYPTION_KEY is not set in the .env file',
  ],
];
test.each(options)('AC-02 D-07: exit 2 and nothing changed when %s', async (_, given, expected) => {
  const target = await world.target(source);
  // Nobody listens there, and nobody else will: it needs the rights of an administrator.
  world.ports.add(1);
  const before = await stateOf(target);
  const { code, output } = await target.restore(set, given);
  expect(output).toContain(expected);
  expect(code).toBe(2);
  expect(await stateOf(target)).toBe(before);
});

test('AC-02: exit 2 when one address names another server', async () => {
  const target = await world.target(source);
  const { code, output } = await target.restore(set, {
    env: { GEO_DATABASE_URL: second.url('postgres_other') },
  });
  expect(output).toContain('GEO_DATABASE_URL and BACKUP_POSTGRES_CONTAINER name different servers');
  expect(code).toBe(2);
});

test('AC-02 D-07: (g) without a set, exit 2 with the usage', async () => {
  const target = await world.target(source);
  for (const command of ['restore', 'verify']) {
    const { code, output } = await target.run(command, { input: '' });
    expect(output).toContain('pnpm backup:restore --set <name> [--lost-2fa-key]');
    expect(code).toBe(2);
  }
});

test('AC-02: (h) a restore of the same target from another backup folder is refused while one runs', async () => {
  const target = await world.target(source);
  const other = await source.copy();
  const rule = { match: `--dbname=msrp_restore_${DATABASES[1]}`, action: 'hold' as const };
  const running = await target.startRestore(set, { rules: [rule] });
  await running.shim.arrived(rule.match);
  const during = await databasesOf(world.postgres.url('postgres'));
  const { code, output } = await target.restore(set, { env: { BACKUP_DIR: other.folder } });
  expect(output).toContain('Another backup command is running');
  expect(code).toBe(2);
  expect(await databasesOf(world.postgres.url('postgres'))).toEqual(during);
  await running.shim.release(rule.match);
  expect((await running.done).code, running.output).toBe(0);
});

const meanwhile: [string, Arrange, (target: Target) => string][] = [
  [
    'a table was made',
    sql('identity', 'CREATE TABLE somebody (id int); INSERT INTO somebody VALUES (1)'),
    (it) => NOT_EMPTY(`${it.name}_identity`),
  ],
  ['an object was put into storage', object('media'), (it) => NOT_EMPTY(`${it.name}-media`)],
  [
    'a service was started',
    async ({ data }) => {
      const client = new pg.Client({ connectionString: data.urls.identity });
      await client.connect();
      return () => client.end();
    },
    (it) =>
      `Refused: the platform is running (1 connections to ${it.name}_identity). Stop every service`,
  ],
];
test.each(meanwhile)(
  'AC-02 D-02: exit 2 and nothing changed when %s while the question was open',
  async (_, arrange, expected) => {
    const target = await world.target(source);
    const running = await target.start(['restore', '--set', set]);
    await until('the question', () => Promise.resolve(running.output.includes('Type the name')));
    const undo = await arrange(target);
    try {
      const before = await stateOf(target);
      running.child.stdin?.end(`${set}\n`);
      const { code, output } = await running.done;
      expect(output).toContain(expected(target));
      expect(code).toBe(2);
      expect(await stateOf(target)).toBe(before);
    } finally {
      await undo?.();
    }
  },
);
