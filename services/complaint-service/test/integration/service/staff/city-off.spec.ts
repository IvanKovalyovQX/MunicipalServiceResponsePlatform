import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  DISTRICT,
  Harness,
  KE,
  portalAdmin,
  problem,
  resident,
  staff,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-45 B-21: in a switched-off city staff finish their work, and only transfer stops', async () => {
  const [ex1, pa] = [staff(), portalAdmin()];
  const make = () => h.complaint(service, resident());
  const [closing, releasing] = [await h.taken(service, ex1), await h.taken(service, ex1)];
  const [taking, rejecting, moving] = [await make(), await make(), await make()];
  h.geo.publish(CITY_B);
  h.catalog.offCities.add(CITY_A);
  await service.service.syncCities();
  expect((await service.page(closing)).status).toBe(404);

  expect((await service.staffList(ex1)).body.items).toHaveLength(5);
  const card = (await service.card(ex1, closing)).body;
  expect(card).toMatchObject({ status: 'IN_PROGRESS', unit: { active: true } });
  expect(card.actions).toContain('close');
  await h.done(service, ex1, closing, 'close', { evidenceMediaIds: [await h.photo(ex1)] });
  await h.done(service, ex1, releasing, 'release');
  await h.done(service, ex1, taking, 'take');
  await h.done(service, ex1, rejecting, 'reject', { reason: 'SPAM', comment: 'x' });
  const before = await h.trace(moving);
  const move = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
  const refused = await h.act(service, pa, moving, 'transfer', move);
  expect(refused.status).toBe(409);
  expect(problem(refused).errors).toEqual([{ field: 'districtId', reason: 'NO_DEPARTMENT' }]);
  expect(await h.trace(moving)).toEqual(before);
});
