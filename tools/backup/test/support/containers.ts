import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { connect } from 'node:net';
import { promisify } from 'node:util';
import { S3Client } from '@aws-sdk/client-s3';
import pg from 'pg';
import { POSTGRES_IMAGE } from '../../src/domain/databases.ts';

const run = promisify(execFile);
/** Every container of these tests and of the test stack. Nothing else is ever touched. */
export const PREFIX = 'msrp-bktest-';
const MINIO_IMAGE =
  'cgr.dev/chainguard/minio@sha256:c993248207127cc1e7d551822093bfc1c23b11b23fa27dea9b97544de95571b7';

export async function docker(...args: string[]): Promise<string> {
  const { stdout } = await run('docker', args, { maxBuffer: 64 * 1024 * 1024 }).catch(
    // The usual error repeats the whole command, and with it the passwords of the containers.
    ({ stderr = '', code }: { stderr?: string; code?: unknown }) => {
      throw new Error(`docker ${args[0]} failed (${String(code)}): ${stderr.trim()}`);
    },
  );
  return stdout.trim();
}
export const secret = () => randomBytes(18).toString('hex');

export async function until<T>(
  what: string,
  ask: () => Promise<T | false | null | undefined>,
  timeoutMs = 30_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const answer = await ask();
    if (answer) return answer;
    if (Date.now() > deadline) throw new Error(`Waited too long: ${what}`);
    await pause(50);
  }
}

/** Waits for a started container. One that never gets ready is removed. */
async function ready(id: string, what: string, ask: () => Promise<boolean>, timeoutMs?: number) {
  await until(what, ask, timeoutMs).catch(async (error: unknown) => {
    await removeContainer(id);
    throw error;
  });
}

/**
 * Asks over the port. A command in the container that comes before the server would make the
 * cookie file of the server, with an owner that the server cannot read.
 */
const speaksAmqp = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1', () => socket.write('AMQP\0\0\x09\x01'));
    socket.setTimeout(2_000, () => socket.destroy());
    socket.once('data', () => (resolve(true), socket.destroy()));
    socket.on('error', () => undefined).on('close', () => resolve(false));
  });

async function portOf(id: string, port: number): Promise<number> {
  const mapped = await docker('port', id, `${port}/tcp`);
  return Number(/^127\.0\.0\.1:(\d+)$/m.exec(mapped)?.[1]);
}

const volumeOf = (container: string) =>
  container.replace(/-pg$/, '_postgres').replace(/-s3$/, '_minio');

export interface PostgresContainer {
  readonly id: string;
  readonly name: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  url(database: string, port?: number): string;
  remove(): Promise<void>;
}

export async function startPostgres(
  name: string,
  settings: readonly string[] = [],
  { isKept = false } = {},
): Promise<PostgresContainer> {
  const [user, password] = ['bk_owner', secret()];
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`],
    ...['-p', '127.0.0.1::5432', '--shm-size', '128m'],
    // The mount of the compose file. A kept one has a volume with a name, as there.
    ...(isKept
      ? ['-v', `${volumeOf(name)}:/var/lib/postgresql`]
      : ['--tmpfs', '/var/lib/postgresql:rw']),
    ...['-e', `POSTGRES_USER=${user}`, '-e', `POSTGRES_PASSWORD=${password}`],
    ...['-e', 'POSTGRES_DB=postgres', POSTGRES_IMAGE, 'postgres'],
    ...['fsync=off', ...settings].flatMap((it) => ['-c', it]),
  );
  const port = await portOf(id, 5432);
  const url = (database: string, at = port) =>
    `postgres://${user}:${password}@127.0.0.1:${at}/${database}`;
  await ready(id, 'PostgreSQL', async () => {
    const client = new pg.Client({ connectionString: url('postgres') });
    client.on('error', () => undefined);
    try {
      await client.connect();
      return true;
    } catch {
      return false;
    } finally {
      await client.end().catch(() => undefined);
    }
  });
  return { ...{ id, name, port, user, password, url }, remove: () => removeContainer(id) };
}

export interface MinioContainer {
  readonly id: string;
  readonly port: number;
  readonly endpoint: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly s3: S3Client;
  remove(): Promise<void>;
}

export async function startMinio(name: string, { isKept = false } = {}): Promise<MinioContainer> {
  const [accessKeyId, secretAccessKey] = [secret(), secret()];
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`, '--user', '0'],
    ...['-p', '127.0.0.1::9000', '-v', isKept ? `${volumeOf(name)}:/data` : '/data'],
    ...['-e', `MINIO_ROOT_USER=${accessKeyId}`, '-e', `MINIO_ROOT_PASSWORD=${secretAccessKey}`],
    ...[MINIO_IMAGE, 'server', '/data'],
  );
  const port = await portOf(id, 9000);
  const endpoint = `http://127.0.0.1:${port}`;
  await ready(id, 'MinIO', () =>
    fetch(`${endpoint}/minio/health/ready`).then(
      ({ ok }) => ok,
      () => false,
    ),
  );
  const s3 = new S3Client({
    ...{ endpoint, region: 'us-east-1', forcePathStyle: true },
    credentials: { accessKeyId, secretAccessKey },
  });
  const remove = () => {
    s3.destroy();
    return removeContainer(id);
  };
  return { id, port, endpoint, accessKeyId, secretAccessKey, s3, remove };
}

/** With its volumes. By ID, so only what was started here. */
export const removeContainer = async (id: string) => void (await docker('rm', '-f', '-v', id));

const BROKER_IMAGE = 'rabbitmq:4-management';
const REDIS_IMAGE = 'redis:8';
const MAIL_IMAGE = 'axllent/mailpit:latest';

export interface BrokerContainer {
  readonly id: string;
  readonly port: number;
  url(vhost: string, port?: number): string;
  addVhost(vhost: string): Promise<void>;
  remove(): Promise<void>;
}

export async function startBroker(name: string): Promise<BrokerContainer> {
  const [user, password] = ['bk_broker', secret()];
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`],
    ...['--hostname', name, '-p', '127.0.0.1::5672'],
    ...['-e', `RABBITMQ_DEFAULT_USER=${user}`, '-e', `RABBITMQ_DEFAULT_PASS=${password}`],
    BROKER_IMAGE,
  );
  const port = await portOf(id, 5672);
  const control = (...args: string[]) => docker('exec', id, 'rabbitmqctl', '-q', ...args);
  await ready(id, 'RabbitMQ', () => speaksAmqp(port), 90_000);
  return {
    ...{ id, port },
    url: (vhost, at = port) => `amqp://${user}:${password}@127.0.0.1:${at}/${vhost}`,
    addVhost: async (vhost) => {
      await control('add_vhost', vhost);
      await control('set_permissions', '-p', vhost, user, '.*', '.*', '.*');
    },
    remove: () => removeContainer(id),
  };
}

export interface RedisContainer {
  readonly port: number;
  url(database: number): string;
  remove(): Promise<void>;
}

export async function startRedis(name: string): Promise<RedisContainer> {
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`],
    ...['-p', '127.0.0.1::6379', REDIS_IMAGE, 'redis-server', '--save', ''],
  );
  const port = await portOf(id, 6379);
  await ready(id, 'Redis', () =>
    docker('exec', id, 'redis-cli', 'ping').then(
      (answer) => answer === 'PONG',
      () => false,
    ),
  );
  const url = (database: number) => `redis://127.0.0.1:${port}/${database}`;
  return { port, url, remove: () => removeContainer(id) };
}

export interface MailContainer {
  readonly smtpPort: number;
  readonly httpPort: number;
  remove(): Promise<void>;
}

export async function startMail(name: string): Promise<MailContainer> {
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`],
    ...['-p', '127.0.0.1::1025', '-p', '127.0.0.1::8025', MAIL_IMAGE],
  );
  const [smtpPort, httpPort] = [await portOf(id, 1025), await portOf(id, 8025)];
  await ready(id, 'the mail stub', () =>
    fetch(`http://127.0.0.1:${httpPort}/readyz`).then(
      ({ ok }) => ok,
      () => false,
    ),
  );
  return { smtpPort, httpPort, remove: () => removeContainer(id) };
}
