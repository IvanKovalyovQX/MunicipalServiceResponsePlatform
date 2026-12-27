import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { assertOwnRecords, assertOwnTargets, Running } from './support/run.ts';
import { SERVICES, type Service } from './support/services.ts';
import { NOT_USED, systemEnv } from './support/system-env.ts';
import { SHARED_PORTS } from './support/targets.ts';

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'bktest-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

const OWN = {
  ...{
    GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1:55001/geo',
    S3_ENDPOINT: 'http://127.0.0.1:55002',
  },
  BACKUP_POSTGRES_CONTAINER: 'msrp-bktest-1-pg',
};
test.each([
  ['the shared database port', { GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1:5432/geo' }],
  ['a database address without port', { GEO_DATABASE_URL: 'postgres://u:p@127.0.0.1/geo' }],
  ['the shared storage port', { S3_ENDPOINT: 'http://127.0.0.1:9000' }],
  ['another host', { S3_ENDPOINT: 'http://storage.example:55002' }],
  ['a shared container', { BACKUP_POSTGRES_CONTAINER: 'msrp-postgres-1' }],
])('AC-NFR-01: these tests refuse %s before the tool starts', async (_, over) => {
  expect(() => assertOwnTargets(OWN)).not.toThrow();
  await expect(Running.start(folder, ['create'], { ...OWN, ...over }, new Set())).rejects.toThrow(
    'Refusing to use',
  );
});

test('AC-05: with no settings the tool exits 2 and connects to nothing', async () => {
  const running = await Running.start(folder, ['create'], {}, new Set());
  const { code, output } = await running.done;
  expect(output).toContain('is not set');
  expect(code).toBe(2);
  expect(await running.shim.calls()).toEqual([]);
});

test('AC-NFR-01: a call for a shared container is refused by the stand-in and noticed', async () => {
  const running = await Running.start(folder, ['create'], {}, new Set());
  await running.done;
  const code = await new Promise((resolve) =>
    execFile(join(running.shim.folder, 'docker'), ['exec', 'msrp-postgres-1', 'true'], (error) =>
      resolve(error?.code),
    ),
  );
  expect(code).toBe(97);
  expect(await running.shim.refused()).toContain('msrp-postgres-1');
});

const shared: [string, Record<string, string>][] = [
  ...SHARED_PORTS.map((port): [string, Record<string, string>] => [
    `port ${port}`,
    { MEDIA_SERVICE_PORT: String(port) },
  ]),
  ['the shared broker', { RABBITMQ_URL: 'amqp://u:p@127.0.0.1:5672' }],
  ['the shared Redis', { REDIS_URL: 'redis://127.0.0.1:6379' }],
  ['the shared mail stub', { SMTP_URL: 'smtp://127.0.0.1:1025' }],
  ['the shared scanner', { CLAMAV_HOST: '127.0.0.1', CLAMAV_PORT: '3310' }],
  ['a broker on another host', { RABBITMQ_URL: 'amqp://u:p@broker.example:55003' }],
  ['a port that this run has not made', { MEDIA_SERVICE_PORT: '55999' }],
];
test.each(shared)('AC-NFR-01: these tests refuse %s before anything starts', async (_, over) => {
  const ports = new Set([55_001, 55_002]);
  expect(() => assertOwnTargets(OWN, ports)).not.toThrow();
  await expect(Running.start(folder, ['restore'], { ...OWN, ...over }, ports)).rejects.toThrow(
    'Refusing to use',
  );
});

test('AC-NFR-01: every setting of .env.example is made by these tests or named as not used', async () => {
  const example = await readFile(new URL('../../../.env.example', import.meta.url), 'utf8');
  const names = [...example.matchAll(/^#? ?([A-Z][A-Z0-9_]+)=/gm)].map(([, name = '']) => name);
  expect(names.length).toBeGreaterThan(80);
  const local = 'http://127.0.0.1:55001';
  const service = Object.fromEntries(SERVICES.map((name) => [name, 55_001])) as Record<
    Service,
    number
  >;
  const made = systemEnv({
    ...{ database: () => 'postgres://u:p@127.0.0.1:55001/x', broker: local, redis: local },
    storage: { endpoint: local, accessKeyId: 'a', secretAccessKey: 'b' },
    buckets: { media: 'm', uploads: 'u', tiles: 't' },
    ...{ smtpPort: 55_001, scannerPort: 55_001, service, webPort: 55_001 },
    totp: { key: 'k', id: '1' },
  });
  const isTool = (name: string) => name.startsWith('BACKUP_');
  expect(names.filter((name) => !(name in made) && !(name in NOT_USED) && !isTool(name))).toEqual(
    [],
  );
});

test('AC-NFR-01: a connection to a port that is not of the run is noticed', async () => {
  const server = createServer((socket) => socket.end());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const probe = new URL('support/probe.mjs', import.meta.url).href;
  const record = join(folder, 'probe-by-hand');
  const script = `require('node:net').connect(${port}, '127.0.0.1').on('close', () => process.exit())`;
  await promisify(execFile)(process.execPath, ['--import', probe, '-e', script], {
    env: { PATH: process.env.PATH, BKTEST_PROBE: record },
  });
  await new Promise((resolve) => server.close(resolve));
  expect(await readFile(record, 'utf8')).toContain(`"port":${port}`);
  await expect(assertOwnRecords(record, new Set([port + 1]))).rejects.toThrow(`:${port}`);
  await expect(assertOwnRecords(record, new Set([port]))).resolves.toBeUndefined();
});

test('AC-NFR-01: no file of these tests starts a program with an env file or a shared command', async () => {
  const support = await readdir(new URL('support/', import.meta.url));
  const files = [
    ...support.map((name) => `support/${name}`),
    'system/platform.spec.ts',
    'system/losses.spec.ts',
  ];
  for (const name of files) {
    const text = await readFile(new URL(name, import.meta.url), 'utf8');
    expect(text, name).not.toMatch(/--env-file|infra:up|infra:down|env:start/);
  }
});
