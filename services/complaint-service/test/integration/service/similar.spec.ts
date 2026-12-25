import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, K, KE, O1, O2, resident, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-39 CMP-05, DF-12: active ones of the same object and category', async () => {
  const [r1, r2] = [resident(), resident()];
  const own = await h.complaint(service, r1);
  const other = await h.complaint(service, r2);
  await h.complaint(service, r2, { categoryId: KE });
  await h.complaint(service, r2, { objectId: O2 });
  await h.close(await h.complaint(service, r2));
  await h.reject(await h.complaint(service, r2));
  const query = `?objectId=${O1}&categoryId=${K}`;
  const { items } = (await service.similar(r1, query)).body;
  expect(items.map(({ id, own, subscribed }) => [id, own, subscribed])).toEqual([
    [other, false, false],
    [own, true, false],
  ]);
  // The schema is closed. The text waits for a moderator.
  expect(items[0]).not.toHaveProperty('description');
  await service.subscribe(r1, other);
  expect((await service.similar(r1, query)).body.items[0]?.subscribed).toBe(true);
  expect(
    (await service.similar(r2, query)).body.items.map((it) => [it.own, it.subscribed]),
  ).toEqual([
    [true, false],
    [false, false],
  ]);

  const page = (await service.similar(r1, `${query}&limit=1`)).body;
  const next = (await service.similar(r1, `${query}&limit=1&cursor=${page.nextCursor}`)).body;
  expect([page.items[0]?.id, next.items[0]?.id, next.nextCursor]).toEqual([other, own, null]);
  for (const bad of ['', `?objectId=${O1}`, `?categoryId=${K}`, `${query}&own=true`]) {
    expect((await service.similar(r1, bad)).status, bad).toBe(400);
  }
});
