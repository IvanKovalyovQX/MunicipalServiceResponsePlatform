import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { CITY_A, CITY_B, Harness, K, KB, O2, OB, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-34 DF-21, ADM-05, ADM-07: names stay as they were when it was submitted', async () => {
  const r1 = resident();
  const id = await h.complaint(service, r1, { objectId: O2 });
  const read = async () => ({
    history: (await service.history(O2)).body,
    page: (await service.page(id)).body,
    own: { ...(await service.ownPage(r1, id)).body, files: null },
    list: (await service.own(r1)).body,
  });
  const before = await read();
  expect(before.page.category.name.en).toBe('Road surfacing');
  const other = { uk: 'Інша назва', en: 'Another name' };
  h.catalog.change(K, { name: other, enabled: false });
  h.geo.change(O2, { title: other, districtName: other, status: 'HIDDEN' });
  await service.service.syncCities();
  expect(await read()).toEqual(before);
});

test('AC-41 HIS-01, OI-02: a city that is switched off, and on again', async () => {
  const [r1, r2] = [resident(), resident()];
  h.catalog.change(K, { enabled: true });
  const id = await h.complaint(service, r1, { objectId: OB, categoryId: KB });
  const read = async () => ({
    history: (await service.history(OB)).body.items.length,
    page: (await service.page(id)).status,
    subscription: (await service.subscription(r2, id)).status,
    similar: (await service.similar(r2, `?objectId=${OB}&categoryId=${KB}`)).body.items.length,
    own: (await service.ownPage(r1, id)).status,
    list: (await service.own(r1)).body.items.length,
  });
  const shown = { history: 1, page: 200, subscription: 200, similar: 1, own: 200, list: 1 };
  expect(await read()).toEqual(shown);
  h.geo.publish(CITY_A);
  await service.service.syncCities();
  const hidden = { history: 0, page: 404, subscription: 404, similar: 0, own: 200, list: 1 };
  expect(await read()).toEqual(hidden);
  expect((await service.subscribe(r2, id)).status).toBe(404);
  h.geo.publish(CITY_A, CITY_B);
  await service.service.syncCities();
  expect(await read()).toEqual(shown);
});

test('AC-41 spec 4.8: the cities are read regularly, and an outage changes nothing', async () => {
  const geo = await new HttpFaultProxy(h.geo.url).up();
  const running = await h.running({ geoUrl: geo.url });
  const id = await h.complaint(service, resident(), { objectId: OB, categoryId: KB });
  h.geo.mode = 'fails';
  const calls = geo.calls.length;
  await vi.waitUntil(() => geo.calls.length >= calls + 2, { timeout: 10_000 });
  expect((await running.page(id)).status).toBe(200);
  h.geo.mode = 'answers';
  h.geo.publish(CITY_A);
  await vi.waitUntil(async () => (await running.page(id)).status === 404, { timeout: 10_000 });
  h.geo.publish(CITY_A, CITY_B);
  await vi.waitUntil(async () => (await running.page(id)).status === 200, { timeout: 10_000 });
  await running.stop();
  await geo.down();
});
