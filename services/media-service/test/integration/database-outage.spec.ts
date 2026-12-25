import { randomUUID } from 'node:crypto';
import { requireEnv } from '@msrp/service-kit';
import pg from 'pg';
import { expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, problem, resident } from './harness.ts';

test('AC-46 NFR-06: the database goes away and comes back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const h = await Harness.create();
  const service = await h.running();
  const database = new URL(h.settings.databaseUrl).pathname.slice(1);
  const administer = async (...statements: string[]) => {
    const client = new pg.Client({ connectionString: requireEnv('MEDIA_TEST_DATABASE_URL') });
    await client.connect();
    for (const statement of statements) await client.query(statement);
    await client.end();
  };
  const restore = () => administer(`ALTER DATABASE ${database} ALLOW_CONNECTIONS true`);
  try {
    const actor = resident();
    const pending = await service.upload(actor, 'PHOTO', await photo('jpg', 4000, 3000));
    await administer(
      `ALTER DATABASE ${database} ALLOW_CONNECTIONS false`,
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${database}'`,
    );
    const calls = [
      () => service.request(actor, 'PHOTO', 1000),
      () => service.get(actor, pending),
      () => service.complete(actor, pending),
      () => service.remove(actor, pending),
      () => service.facts([pending]),
      () => service.links(randomUUID(), [pending]),
      () => service.attach(actor, [pending], randomUUID()),
      () => service.release([pending], randomUUID()),
    ];
    // More than three intervals of one second, and more failures than the pool has connections.
    for (let round = 0; round < 4; round++) {
      for (const call of calls) {
        const answer = await call();
        expect(answer.status).toBe(503);
        expect(problem(answer).code).toBe('SERVICE_UNAVAILABLE');
        expect(JSON.stringify(answer.body)).not.toMatch(/select|update|insert|postgres/i);
      }
      expect((await fetch(`${service.url}/health/live`)).status).toBe(200);
      expect((await fetch(`${service.url}/health/ready`)).status).toBe(503);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
    await restore();
    await vi.waitUntil(async () => (await fetch(`${service.url}/health/ready`)).ok, {
      timeout: 15_000,
    });
    await vi.waitUntil(async () => (await service.get(actor, pending)).body.status === 'READY', {
      ...{ timeout: 90_000, interval: 200 },
    });
    expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  } finally {
    await restore();
    await h.close();
    vi.restoreAllMocks();
  }
});
