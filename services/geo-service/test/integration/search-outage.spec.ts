import pg from 'pg';
import { TcpProxy } from '@msrp/test-kit';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { addCity, addObject, createDatabase, startGeo, type Geo } from './harness.ts';

const MARKER = 'Таємна вулиця 77123';
const SECRETS = ['Таємна', 'таємна', '77123', encodeURIComponent('Таємна')];
let url: string;
let geo: Geo;
let cityId: string;
let objectId: string;
let proxy: TcpProxy;
let output: string[];

beforeEach(async () => {
  url = await createDatabase();
  const { hostname, port } = new URL(url);
  proxy = await new TcpProxy({ host: hostname, port: Number(port) }).up();
  const through = new URL(url);
  through.port = String(proxy.port);
  geo = await startGeo(url, through.href);
  const city = await addCity(geo.db);
  ({ cityId } = city);
  objectId = await addObject(geo.db, city, { title: MARKER, x: 0, y: 0 });
  output = [];
  const record = (...values: unknown[]) => void output.push(values.map(String).join(' '));
  for (const method of ['log', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation(record);
  }
});
afterEach(async () => {
  vi.restoreAllMocks();
  await geo.stop();
  await proxy.down();
});

const search = async () => {
  const started = Date.now();
  const query = new URLSearchParams({ cityId, q: MARKER });
  const { status, body } = await geo.get(`/objects/search?${query.toString()}`);
  return { status, body, seconds: (Date.now() - started) / 1_000 };
};
const expectNoSecrets = (text: string) => {
  for (const secret of SECRETS) expect(text).not.toContain(secret);
};

test('AC-NFR-10, AC-NFR-09: a locked table stops searches, but not the map', async () => {
  const locker = new pg.Client({ connectionString: url });
  await locker.connect();
  await locker.query('BEGIN; LOCK TABLE geo_object IN ACCESS EXCLUSIVE MODE');
  const searches = Promise.all(Array.from({ length: 20 }, search));
  const cities = await geo.get('/cities');
  expect(cities.status).toBe(200);
  for (const { status, body, seconds } of await searches) {
    expect(status).toBe(503);
    expect(body).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(seconds).toBeLessThan(5);
    expectNoSecrets(JSON.stringify(body));
  }
  const { rows } = await geo.db.query(
    `SELECT 1 FROM pg_stat_activity
     WHERE datname = current_database() AND state = 'active' AND query LIKE '%search_vector%'
       AND pid <> pg_backend_pid()`,
  );
  expect(rows).toEqual([]);
  await locker.query('ROLLBACK');
  await locker.end();
  expect(await search()).toMatchObject({
    status: 200,
    body: { items: [{ title: { uk: MARKER } }] },
  });
  expect(output).not.toEqual([]);
  expectNoSecrets(output.join('\n'));
}, 20_000);

test('AC-NFR-10: a steady flow of slow searches is answered before the gateway gives up', async () => {
  const locker = new pg.Client({ connectionString: url });
  await locker.connect();
  await locker.query('BEGIN; LOCK TABLE geo_object IN ACCESS EXCLUSIVE MODE');
  const searches: ReturnType<typeof search>[] = [];
  for (let sent = 0; sent < 96; sent++) {
    searches.push(search());
    await new Promise((resolve) => setTimeout(resolve, 90));
  }
  const answers = await Promise.all(searches);
  await locker.query('ROLLBACK');
  await locker.end();
  expect([...new Set(answers.map(({ status }) => status))]).toEqual([503]);
  expect(Math.max(...answers.map(({ seconds }) => seconds))).toBeLessThan(5);
}, 30_000);

test('AC-NFR-10: an object opens while searches hold all their connections', async () => {
  const held = await Promise.all(Array.from({ length: 10 }, () => geo.searchPool.connect()));
  try {
    const [found, opened] = await Promise.all([search(), geo.get(`/objects/${objectId}`)]);
    expect(found.status).toBe(503);
    expect(opened).toMatchObject({ status: 200, body: { title: { uk: MARKER } } });
  } finally {
    for (const connection of held) connection.release();
  }
}, 20_000);

test('AC-NFR-09: a lost database gives 503 and logs no search text', async () => {
  expect((await search()).status).toBe(200);
  await proxy.down();
  expect(await search()).toMatchObject({ status: 503 });
  expect(output).not.toEqual([]);
  expectNoSecrets(output.join('\n'));
}, 20_000);
