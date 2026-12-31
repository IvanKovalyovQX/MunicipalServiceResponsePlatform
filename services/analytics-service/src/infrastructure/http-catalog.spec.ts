import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test, vi } from 'vitest';
import { HttpCatalog } from './http-catalog.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const ID = 'aaaaaaaa-0000-4000-8000-000000000002';
const part = { id: ID, name: { uk: 'Північ', en: 'North' }, active: false };
const right = {
  ...{ districts: [part], departments: [part] },
  units: [{ id: ID, departmentId: ID, districtId: ID }],
};
const ask = (url = 'http://catalog.test') => new HttpCatalog(url, 'token').structureOf(CITY);
afterEach(() => vi.unstubAllGlobals());

test('stage2-statistics-breakdown AC-06 (reading only): what is not a structure is no answer', async () => {
  const stub = (answer: () => Response) => vi.stubGlobal('fetch', () => Promise.resolve(answer()));
  stub(() => Response.json(right));
  expect(await ask()).toEqual(right);
  const wrong = [
    ...[null, [], {}, { ...right, units: undefined }, { ...right, districts: [null] }],
    ...[
      { ...right, districts: [{ ...part, active: undefined }] },
      { ...right, units: [{ id: ID }] },
    ],
    { ...right, departments: [{ ...part, name: { uk: 'Північ' } }] },
  ];
  for (const body of wrong) {
    stub(() => Response.json(body));
    await expect(ask(), JSON.stringify(body)).rejects.toThrow('CATALOG_NOT_VALID');
  }
  stub(() => new Response('', { status: 404 }));
  await expect(ask()).rejects.toThrow('CATALOG_404');

  // One that takes the request and never answers.
  vi.unstubAllGlobals();
  const server = createServer(() => undefined).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const started = performance.now();
  await expect(ask(`http://127.0.0.1:${port}`)).rejects.toThrow('CATALOG_UNAVAILABLE');
  expect(performance.now() - started).toBeGreaterThan(1_900);
  expect(performance.now() - started).toBeLessThan(3_000);
  server.closeAllConnections();
  server.close();
});
