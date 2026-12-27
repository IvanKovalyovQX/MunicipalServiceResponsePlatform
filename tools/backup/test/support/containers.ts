import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';
import { S3Client } from '@aws-sdk/client-s3';
import pg from 'pg';
import { POSTGRES_IMAGE } from '../../src/domain/databases.ts';

const run = promisify(execFile);
/** Every container of these tests and of the test stack. Nothing else is ever touched. */
export const PREFIX = 'msrp-bktest-';
const MINIO_IMAGE =
  'cgr.dev/chainguard/minio@sha256:c993248207127cc1e7d551822093bfc1c23b11b23fa27dea9b97544de95571b7';

export const docker = async (...args: string[]) =>
  (await run('docker', args, { maxBuffer: 64 * 1024 * 1024 })).stdout.trim();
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

async function portOf(id: string, port: number): Promise<number> {
  const mapped = await docker('port', id, `${port}/tcp`);
  return Number(/^127\.0\.0\.1:(\d+)$/m.exec(mapped)?.[1]);
}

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
    ...(isKept ? [] : ['--tmpfs', '/var/lib/postgresql:rw']),
    ...['-e', `POSTGRES_USER=${user}`, '-e', `POSTGRES_PASSWORD=${password}`],
    ...['-e', 'POSTGRES_DB=postgres', POSTGRES_IMAGE, 'postgres'],
    ...['fsync=off', ...settings].flatMap((it) => ['-c', it]),
  );
  const port = await portOf(id, 5432);
  const url = (database: string, at = port) =>
    `postgres://${user}:${password}@127.0.0.1:${at}/${database}`;
  await until('PostgreSQL', async () => {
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

export async function startMinio(name: string): Promise<MinioContainer> {
  const [accessKeyId, secretAccessKey] = [secret(), secret()];
  const id = await docker(
    ...['run', '-d', '--name', name, '--label', `msrp.bktest=${name}`, '--user', '0'],
    ...['-p', '127.0.0.1::9000', '-v', '/data'],
    ...['-e', `MINIO_ROOT_USER=${accessKeyId}`, '-e', `MINIO_ROOT_PASSWORD=${secretAccessKey}`],
    ...[MINIO_IMAGE, 'server', '/data'],
  );
  const port = await portOf(id, 9000);
  const endpoint = `http://127.0.0.1:${port}`;
  await until('MinIO', () =>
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
