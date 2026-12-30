import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DATABASES } from '../src/domain/databases.ts';
import { withPool } from './support/data-d.ts';
import { World } from './support/world.ts';

const LIMIT = 20;
let world: World;
beforeAll(async () => {
  const settings = [`max_connections=${LIMIT}`, 'superuser_reserved_connections=0'];
  world = await World.create({ settings });
});
afterAll(() => world?.close());

/** Takes every connection that the server gives. */
async function takeAll(): Promise<pg.Client[]> {
  const clients: pg.Client[] = [];
  for (;;) {
    const client = new pg.Client({ connectionString: world.postgres.url('postgres') });
    client.on('error', () => undefined);
    try {
      await client.connect();
    } catch (error) {
      if ((error as { code?: string }).code !== '53300') throw error;
      expect(clients.length).toBeGreaterThan(8);
      return clients;
    }
    clients.push(client);
  }
}

test('AC-NFR-02 NFR-07: seven connections before each dump, never more than eight', async () => {
  const it = await world.case();
  const matches = DATABASES.map(
    (name) => `--dbname=${new URL(it.data.urls[name]).pathname.slice(1)}`,
  );
  const running = await it.start('create', {
    rules: matches.map((match) => ({ match, action: 'hold' as const })),
  });
  for (const match of matches) {
    await running.shim.arrived(match);
    const open = await withPool(world.postgres.url('postgres'), async (pool) => {
      const { rows } = await pool.query<{ name: string }>(
        `SELECT application_name AS name FROM pg_stat_activity
         WHERE application_name IN ('msrp-backup', 'pg_dump')`,
      );
      return rows.map(({ name }) => name);
    });
    expect(open, match).toEqual(Array(7).fill('msrp-backup'));
    await running.shim.release(match);
  }
  expect((await running.done).code).toBe(0);
});

test('AC-NFR-02 NFR-07: eight free connections are enough for the whole run', async () => {
  const it = await world.case();
  const clients = await takeAll();
  for (const client of clients.splice(0, 8)) await client.end();
  const { code, output } = await it.run('create');
  for (const client of clients) await client.end();
  expect(output).toContain('Run: pnpm backup:check');
  expect(code).toBe(0);
});

test.each([0, 7])(
  'AC-NFR-02 NFR-07: with only %i free connections the run fails with a message',
  async (free) => {
    const it = await world.case();
    const clients = await takeAll();
    for (const client of clients.splice(0, free)) await client.end();
    const { code, output } = await it.run('create');
    expect(output).toContain('the database server has no free connection');
    expect(code).toBe(1);
    for (const client of clients) await client.end();
    // With free connections the same system can be saved.
    expect((await it.run('create')).code).toBe(0);
    expect(await it.sets()).toHaveLength(1);
  },
);
