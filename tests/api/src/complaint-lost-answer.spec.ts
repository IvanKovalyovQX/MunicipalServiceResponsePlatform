import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HttpFaultProxy } from '@msrp/test-kit';
import { LOGS, stackEnv, url } from '../stack/env.ts';
import { contentOf, newPhoto, stateOf } from './fixtures/complaints.ts';
import { ownRow } from './fixtures/media.ts';
import { signedInResident } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import { expect, test } from './fixtures/test.ts';

test('AC-21 CMP-09: a complaint whose answer got lost at the gateway is not undone', async () => {
  test.setTimeout(180_000);
  // The answers of its own gateway pass through the proxy. Everything else is the usual stack.
  const proxy = await new HttpFaultProxy(url('complaint')).up();
  const port = 4020;
  const log = openSync(new URL('api-gateway-lost-answer.log', LOGS), 'a');
  const gateway = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: fileURLToPath(new URL('../../../services/api-gateway', import.meta.url)),
    env: {
      ...{ ...process.env, ...stackEnv() },
      ...{ API_GATEWAY_PORT: String(port), COMPLAINT_SERVICE_URL: proxy.url },
    },
    stdio: ['ignore', log, log],
  });
  try {
    const base = `http://localhost:${port}`;
    const isReady = () =>
      fetch(`${base}/health/ready`).then(
        ({ ok }) => ok,
        () => false,
      );
    await expect.poll(isReady, { timeout: 30_000 }).toBe(true);
    const { visitor } = await signedInResident();
    const photo = await newPhoto(visitor);
    const body = await contentOf(visitor, { mediaIds: [photo] });
    const key = randomUUID();
    remember('idempotency key', key);
    const post = () =>
      visitor.api.fetch(`${base}/api/v1/complaints`, {
        ...{ method: 'POST', data: body, headers: { 'idempotency-key': key } },
      });
    proxy.dropAnswer('/api/v1/complaints');
    expect((await post()).status()).toBe(502);
    const { complaint_id: id } = (await ownRow(photo)) ?? {};
    expect(await stateOf(visitor)).toEqual([{ complaints: 1, submissions: 1 }]);
    // Recovery of the stack looks at everything older than ten seconds, once a second.
    await new Promise((resolve) => setTimeout(resolve, 60_000));

    const again = await post();
    expect([again.status(), ((await again.json()) as { id: string }).id]).toEqual([200, id]);
    expect(await ownRow(photo)).toMatchObject({ complaint_id: id, expires_at: null });
    expect(await stateOf(visitor)).toEqual([{ complaints: 1, submissions: 1 }]);
  } finally {
    const ended = once(gateway, 'exit');
    if (gateway.exitCode === null) {
      gateway.kill();
      await ended;
    }
    await proxy.down();
  }
});
