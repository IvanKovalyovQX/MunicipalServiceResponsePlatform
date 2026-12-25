import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterEach, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const children: ChildProcess[] = [];
afterEach(async () => {
  for (const child of children.splice(0)) {
    if (child.exitCode !== null) continue;
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    await exited;
  }
});

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** Starts the real process with every dependency refusing connections. */
async function run(entry: string, extra: NodeJS.ProcessEnv = {}) {
  const [port, closed] = [await freePort(), await freePort()];
  const child = spawn(process.execPath, ['--import', 'tsx', entry], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      NOTIFICATION_SERVICE_PORT: String(port),
      NOTIFICATION_DATABASE_URL: `postgres://nobody:canary-pg@127.0.0.1:${closed}/none`,
      RABBITMQ_URL: `amqp://nobody:canary-mq@127.0.0.1:${closed}`,
      SMTP_URL: `smtp://127.0.0.1:${closed}`,
      MAIL_FROM: 'MSRP <no-reply@msrp.example>',
      IDENTITY_SERVICE_URL: `http://127.0.0.1:${closed}`,
      IDENTITY_NOTIFICATION_TOKEN: 'canary-token',
      COMPLAINT_SERVICE_URL: `http://127.0.0.1:${closed}`,
      COMPLAINT_NOTIFICATION_TOKEN: 'canary-complaint-token',
      CITIZEN_WEB_URL: 'http://localhost:5173',
      SERVICE_PORTAL_URL: 'http://localhost:5174',
      ...extra,
    },
  });
  children.push(child);
  let output = '';
  child.stdout.on('data', (data: Buffer) => (output += data.toString()));
  child.stderr.on('data', (data: Buffer) => (output += data.toString()));
  const url = `http://127.0.0.1:${port}`;
  return {
    child,
    output: () => output,
    status: (path: string) =>
      fetch(url + path).then(
        (response) => response.status,
        () => 0,
      ),
    setClock: (body: object) =>
      fetch(`${url}/test/clock`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
  };
}
const slow = { timeout: 20_000 };

test('AC-NFR-11 NOT-07: main.ts starts and stays alive with every dependency down', async () => {
  const service = await run('src/main.ts');
  await expect.poll(() => service.status('/health/live'), slow).toBe(200);
  // Several failed connections to the database and the broker.
  const failures = (text: string) => service.output().split(text).length - 1;
  await expect.poll(() => failures('delivery table unavailable'), slow).toBeGreaterThan(8);
  await expect.poll(() => failures('broker unavailable'), slow).toBeGreaterThan(1);
  expect(await service.status('/health/live')).toBe(200);
  expect(await service.status('/health/ready')).toBe(503);
  expect(service.child.exitCode).toBeNull();
  expect(service.output()).not.toContain('canary');
});

test('spec 5.11: main.ts has no clock control', async () => {
  const service = await run('src/main.ts');
  await expect.poll(() => service.status('/health/live'), slow).toBe(200);
  expect((await service.setClock({ now: null })).status).toBe(404);
});

test('spec 5.11: the test entry point sets and resets the clock', async () => {
  const service = await run('src/main.test.ts');
  await expect.poll(() => service.status('/health/live'), slow).toBe(200);
  const now = '2030-01-02T03:04:05.000Z';
  const set = await service.setClock({ now });
  expect([set.status, await set.json()]).toEqual([200, { now }]);
  for (const wrong of [{}, { now: 'tomorrow' }, { now: '2030-13-02T03:04:05Z' }, { now: 1 }]) {
    expect((await service.setClock(wrong)).status).toBe(400);
  }
  const reset = (await (await service.setClock({ now: null })).json()) as { now: string };
  expect(Math.abs(Date.parse(reset.now) - Date.now())).toBeLessThan(10_000);
});

test('spec 5.11: the test entry point refuses to run in production', async () => {
  const service = await run('src/main.test.ts', { NODE_ENV: 'production' });
  await expect.poll(() => service.child.exitCode, slow).toBe(1);
});
