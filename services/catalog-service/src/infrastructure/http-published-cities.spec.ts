import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { HttpPublishedCities } from './http-published-cities.ts';

const TOKEN = 'catalog-to-geo';
const ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const OTHER = 'aaaaaaaa-0000-4000-8000-000000000002';
const district = { id: OTHER, name: { uk: 'Район', en: 'District' } };
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

async function serve(answer: RequestListener) {
  const seen: { readonly url?: string; readonly token?: unknown }[] = [];
  const server = createServer((req, res) => {
    seen.push({ url: req.url ?? '', token: req.headers['x-msrp-service-token'] });
    answer(req, res);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, seen, cities: new HttpPublishedCities(url, TOKEN) };
}
const json =
  (body: unknown, status = 200): RequestListener =>
  (_req, res) =>
    res.writeHead(status).end(JSON.stringify(body));

test('stage3-new-city-catalog AC-09 AC-01 (reading only) ADM-01 D-01: the waiting cities are read with the credential, the public ones without', async () => {
  const items = [{ id: ID, districts: [district] }];
  const { cities, seen } = await serve(json({ items, nextCursor: null }));
  expect(await cities.preparedCities()).toEqual(items);
  expect(await cities.cityIds()).toEqual([ID]);
  expect(seen).toEqual([
    { url: '/internal/prepared-cities', token: TOKEN },
    { url: '/api/v1/cities?limit=100', token: undefined },
  ]);
});

test('stage3-new-city-catalog AC-09 (redirect) D-01: the credential does not follow to another address', async () => {
  const other = await serve(json({ items: [] }));
  const { cities, seen } = await serve((_req, res) =>
    res.writeHead(302, { location: `${other.url}/internal/prepared-cities` }).end(),
  );
  await expect(cities.preparedCities()).rejects.toThrow('UNREACHABLE');
  expect(seen).toHaveLength(1);
  expect(other.seen).toEqual([]);
});

test.each<[string, RequestListener, string]>([
  ['a refused credential', json({}, 401), 'STATUS'],
  ['an older geo-service', json({}, 404), 'NOT_FOUND'],
  ['no JSON', (_req, res) => res.writeHead(200).end('<html>'), 'INVALID'],
  ['no list', json({}), 'INVALID'],
  ['a city without districts', json({ items: [{ id: ID }] }), 'INVALID'],
  ['a wrong district', json({ items: [{ id: ID, districts: [{ id: OTHER }] }] }), 'INVALID'],
  ['a district twice', json({ items: [{ id: ID, districts: [district, district] }] }), 'INVALID'],
  [
    'a district in two cities',
    json({ items: [ID, OTHER].map((id) => ({ id, districts: [district] })) }),
    'INVALID',
  ],
  ['a city twice', json({ items: [ID, ID].map((id) => ({ id, districts: [] })) }), 'INVALID'],
  ['a broken connection', (_req, res) => res.destroy(), 'UNREACHABLE'],
])(
  'stage3-new-city-catalog AC-09 (reading only) DF-04: %s makes the whole answer useless',
  async (_name, answer, reason) => {
    const { cities, seen } = await serve(answer);
    await expect(cities.preparedCities()).rejects.toThrow(reason);
    expect(seen).toHaveLength(1);
  },
);

test('stage3-new-city-catalog AC-09 (timeout) DF-04: no answer is waited for longer than 3 s', async () => {
  const { cities } = await serve(() => undefined);
  const asked = Date.now();
  await expect(cities.preparedCities()).rejects.toThrow('TIMEOUT');
  expect(Date.now() - asked).toBeLessThan(4_500);
}, 10_000);
