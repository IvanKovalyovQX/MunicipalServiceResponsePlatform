/** Makes a clean stack for the API and browser tests. Run before the services start. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { EVENT_EXCHANGE } from '@msrp/contracts/events';
import { management } from '@msrp/test-kit';
import pg from 'pg';
import { S3Storage } from 'media-service/storage';
import {
  assertSeparate,
  COMPLAINT_EVENTS,
  LOGS,
  MAP_UPDATES,
  ROOT,
  stackEnv,
  THRESHOLD_EVENTS,
  VHOST,
} from './env.ts';

const stack = stackEnv();
assertSeparate(stack, process.env);
const env = { ...process.env, ...stack, SEED_SECOND_CITY: 'true' };
const root = new URL('../../../', import.meta.url);
const pnpm = (args: string[], input = '') =>
  execFileSync('pnpm', args, {
    cwd: root,
    env,
    input,
    stdio: ['pipe', 'inherit', 'inherit'],
  });

rmSync(LOGS, { recursive: true, force: true });
rmSync(MAP_UPDATES, { recursive: true, force: true });
// Values of earlier runs would hide that this run recorded none.
rmSync(new URL('../known-values.log', LOGS), { force: true });
mkdirSync(LOGS, { recursive: true });

// Only these names, which nothing but this suite uses.
const admin = new URL(stack.IDENTITY_DATABASE_URL);
admin.pathname = '/postgres';
const client = new pg.Client({ connectionString: admin.href });
await client.connect();
for (const name of [
  'geo_api',
  'identity_api',
  'notification_api',
  'catalog_api',
  'media_api',
  'complaint_api',
  'analytics_api',
]) {
  await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${name}`);
}
await client.end();

await management('DELETE', `vhosts/${VHOST}`).catch(() => undefined);
await management('PUT', `vhosts/${VHOST}`, {});
const user = new URL(stack.RABBITMQ_URL).username;
const all = { configure: '.*', write: '.*', read: '.*' };
await management('PUT', `permissions/${VHOST}/${user}`, all);
await management('PUT', `exchanges/${VHOST}/${EVENT_EXCHANGE}`, { type: 'topic', durable: true });
for (const [queue, routing_key] of [
  [COMPLAINT_EVENTS, 'complaint.#'],
  [THRESHOLD_EVENTS, 'threshold.exceeded.v1'],
] as const) {
  await management('PUT', `queues/${VHOST}/${queue}`, { durable: true });
  await management('POST', `bindings/${VHOST}/e/${EVENT_EXCHANGE}/q/${queue}`, { routing_key });
}

// Files of earlier runs belong to records that no longer exist.
const { S3_ENDPOINT = '', S3_REGION = '', S3_ACCESS_KEY = '', S3_SECRET_KEY = '' } = process.env;
const storage = new S3Storage({
  endpoint: S3_ENDPOINT,
  publicEndpoint: S3_ENDPOINT,
  region: S3_REGION,
  accessKeyId: S3_ACCESS_KEY,
  secretAccessKey: S3_SECRET_KEY,
  uploadBucket: stack.MEDIA_UPLOAD_BUCKET,
  resultBucket: stack.MEDIA_BUCKET,
});
await storage.prepare();
for await (const keys of storage.uploadKeys())
  for (const key of keys) await storage.deleteUpload(key);
await storage.deleteResults('');

pnpm(['db:migrate']);
pnpm(['db:seed']);
const options = ['--email', ROOT.email, '--name', 'Root', '--locale', 'uk'];
pnpm(['staff:create-admin', '--', ...options], `${ROOT.password}\n`);
