import { TcpProxy } from '@msrp/test-kit';
import { expect, test, vi } from 'vitest';
import { openWritePool } from '../../src/infrastructure/pools.ts';
import { PostgresWriterLock } from '../../src/infrastructure/postgres-catalog-writer.ts';
import { HttpPublishedCities } from '../../src/infrastructure/http-published-cities.ts';
import { synchronise } from '../../src/application/synchronise.ts';
import { INITIAL_REASONS } from '../../src/domain/initial-data.ts';
import { A, B, Harness, NOW } from './harness.ts';

test('AC-34 DF-09: without its database the service says 503 and recovers by itself', async () => {
  const written: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((line: string) => written.push(line));
  const h = await Harness.create();
  const direct = new URL(h.databaseUrl);
  const proxy = await new TcpProxy({
    host: direct.hostname,
    port: Number(direct.port || 5432),
  }).up();
  const through = new URL(direct);
  through.hostname = '127.0.0.1';
  through.port = String(proxy.port);
  try {
    const service = await h.instance(through.href);
    await h.sync(service);
    const before = [await service.units(), await service.categories()];
    await proxy.down();
    // More failures than the pool has connections: none of them may be lost.
    for (let i = 0; i < 12; i += 1) {
      const { status, body } = await service.units();
      expect([status, body.code]).toEqual([503, 'SERVICE_UNAVAILABLE']);
    }
    expect((await service.categories()).status).toBe(503);
    expect((await service.allUnits()).status).toBe(503);
    expect((await service.get('/health/ready', null)).status).toBe(503);
    expect((await service.get('/health/live', null)).status).toBe(200);
    expect((await h.sync(service)).outcome).toBe('FAILED');

    await proxy.up();
    await vi.waitUntil(async () => (await service.units()).status === 200, { timeout: 5_000 });
    expect([await service.units(), await service.categories()]).toEqual(before);
    expect((await h.sync(service)).outcome).toBe('APPLIED');
    const log = written.join('\n');
    expect(log).not.toContain(direct.password);
    expect(log).not.toContain('postgres://');
  } finally {
    await proxy.down();
    await h.close();
  }
}, 20_000);

test('AC-34 DF-09: losing the database while geo-service answers ends only that run', async () => {
  const h = await Harness.create();
  try {
    const service = await h.instance();
    h.geo.beforeAnswer = async (path) => {
      if (path === '/cities') return;
      // The run holds its connection and sends nothing over it now.
      await h.sql.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
         WHERE datname = current_database() AND pid <> pg_backend_pid()`,
      );
    };
    expect((await h.sync(service)).outcome).toBe('FAILED');
    h.geo.beforeAnswer = () => Promise.resolve();
    expect((await h.sync(service)).outcome).toBe('APPLIED');
  } finally {
    await h.close();
  }
});

test('AC-34 DF-09: a silently lost database connection ends reads and runs', async () => {
  const h = await Harness.create();
  const direct = new URL(h.databaseUrl);
  const port = Number(direct.port || 5432);
  const proxy = await new TcpProxy({ host: direct.hostname, port }).up();
  const through = new URL(direct);
  through.host = `127.0.0.1:${proxy.port}`;
  const pool = openWritePool(through.href, 500);
  try {
    const service = await h.instance(through.href);
    await h.sync(service);
    expect((await service.units()).status).toBe(200);
    proxy.freeze();
    expect((await service.units()).status).toBe(503);
    expect((await service.units()).status).toBe(200);

    const lock = new PostgresWriterLock(pool);
    const lost = lock.exclusively(async (writer) => {
      proxy.freeze();
      await writer.markSynced(NOW);
    });
    await expect(lost).rejects.toThrow('timeout');
    // The lost connection is not used again. Its lock lives until the server notices the loss.
    await proxy.down();
    await proxy.up();
    await vi.waitUntil(() => lock.exclusively(() => Promise.resolve()), { timeout: 5_000 });
  } finally {
    await pool.end();
    await proxy.down();
    await h.close();
  }
}, 20_000);

test('AC-12 D-05: a connection that stalls and comes back leaves no city half filled', async () => {
  const h = await Harness.create();
  const direct = new URL(h.databaseUrl);
  const port = Number(direct.port || 5432);
  const proxy = await new TcpProxy({ host: direct.hostname, port }).up();
  const through = new URL(direct);
  through.host = `127.0.0.1:${proxy.port}`;
  const pool = openWritePool(through.href, 1_000);
  const lock = new PostgresWriterLock(pool);
  const run = () =>
    synchronise(new HttpPublishedCities(h.geo.url, 'test'), lock, { now: () => NOW });
  const blocker = await h.sql.connect();
  try {
    // The first city stops in the middle of its initial data.
    await blocker.query('BEGIN; LOCK TABLE rejection_reason IN SHARE MODE');
    const asked = new Set<string>();
    h.geo.beforeAnswer = (path) => {
      if (path.includes('/districts')) asked.add(path.split('/districts')[0] ?? '');
      // By now the first city has given up, also on its rollback.
      if (asked.size === 2) proxy.thaw();
      return Promise.resolve();
    };
    const outcome = run();
    await vi.waitUntil(
      async () =>
        (
          await h.rows(`SELECT 1 FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`)
        ).length > 0,
      { interval: 20, timeout: 5_000 },
    );
    proxy.freeze();
    await blocker.query('COMMIT');
    expect(await outcome).toMatchObject({ outcome: 'FAILED', applied: 0 });
    expect(asked.size).toBe(2);
    expect(await h.rows('SELECT 1 FROM department')).toEqual([]);

    await vi.waitUntil(async () => (await run()).outcome === 'APPLIED', { timeout: 5_000 });
    const perCity = await h.rows<{ count: string }>(
      'SELECT city_id, count(*) FROM rejection_reason GROUP BY city_id',
    );
    expect(perCity.map(({ count }) => Number(count))).toEqual(
      [A, B].map(() => INITIAL_REASONS.length),
    );
  } finally {
    blocker.release(true);
    await pool.end();
    await proxy.down();
    await h.close();
  }
}, 20_000);
