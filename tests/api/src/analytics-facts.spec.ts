import type { AdminCategoryRouting, AdminRoutingRule, Unit } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { closingsOf, factOf, untilFact } from './fixtures/analytics.ts';
import { categoryIn, complaintRows, photoInCity, submitted } from './fixtures/complaints.ts';
import { reopened, resolved } from './fixtures/moderation.ts';
import { ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import { listAll, rootVisitor, unitsOf } from './fixtures/people.ts';
import { authors, done, member, note } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

let city: OwnCity;
let admin: Visitor;
let units: Unit[];
test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
  units = await unitsOf(city.id);
});
test.afterAll(() => city.close());

const [NORTH, SOUTH] = [0, 1];
const ROADS = 'Road surfacing';
/** Its department takes street lights. */
const LIGHTING = 'Electrical problems';
const districtId = (index: number) => city.places[index]?.districtId ?? '';

/** The categories with their routes, as the panel shows them. */
async function routing(name: string): Promise<AdminCategoryRouting> {
  const path = `/admin/cities/${city.id}/routing-rules`;
  const found = (await listAll<AdminCategoryRouting>(admin, path)).find(
    (it) => it.name.en === name,
  );
  if (!found) throw new Error('No such category');
  return found;
}
const ruleOf = async (name: string, index: number) =>
  (await routing(name)).rules.find(({ district }) => district.id === districtId(index));
async function unitFor(name: string, index: number): Promise<Unit> {
  const rule = await ruleOf(name, index);
  const found = units.find(({ id }) => id === rule?.unit?.id);
  if (!found) throw new Error('No unit takes this category');
  return found;
}
async function setRoute(name: string, index: number, unitId: string | null) {
  const { id } = await routing(name);
  const seenUnitId = (await ruleOf(name, index))?.unit?.id ?? null;
  const path = `/admin/categories/${id}/routing-rules/${districtId(index)}`;
  return admin.json<AdminRoutingRule>(admin.call('PUT', path, { seenUnitId, unitId }, 200));
}
async function report(author: Visitor, name: string, index: number): Promise<string> {
  const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
  const categoryId = await categoryIn(author, city.id, name);
  const objectId = city.places[index]?.objectId ?? '';
  return (await submitted(author, { categoryId, mediaIds, objectId })).id;
}
const timesOf = async (id: string) =>
  (
    await complaintRows<Record<'created_at' | 'sla_started_at' | 'due_at', Date>>(
      'SELECT created_at, sla_started_at, due_at FROM complaint WHERE id = $1',
      [id],
    )
  )[0];

test('stage2-facts AC-02 ANL-08: what people do reaches the facts, all eight kinds of event', async () => {
  test.setTimeout(240_000);
  const [roads, roadsSouth, lights] = [
    ...[await unitFor(ROADS, NORTH), await unitFor(ROADS, SOUTH), await unitFor(LIGHTING, NORTH)],
  ] as [Unit, Unit, Unit];
  expect(roads.id).not.toBe(lights.id);
  const wish = { cityId: city.id };
  const [exR, exL, pa, [r1]] = await Promise.all([
    member(admin, 'EXECUTOR', { ...wish, units: [roads] }),
    member(admin, 'EXECUTOR', { ...wish, units: [lights] }),
    member(admin, 'PORTAL_ADMIN', wish),
    authors(1),
  ]);
  if (!r1) throw new Error('No resident');

  const x = await report(r1, ROADS, NORTH);
  await untilFact(x, 'OPEN', 1);
  await done(exR, x, 'take');
  await untilFact(x, 'IN_PROGRESS', 2);
  await done(exR, x, 'release');
  await untilFact(x, 'OPEN', 3);
  await done(exR, x, 'take');
  await done(pa, x, 'transfer', {
    ...{ categoryId: (await routing(LIGHTING)).id, districtId: districtId(NORTH) },
    comment: note('For the lighting service'),
  });
  await untilFact(x, 'OPEN', 5);
  await resolved(exL, x);
  await untilFact(x, 'CLOSED', 7);
  const atClosing = await timesOf(x);
  const [closing] = await complaintRows<{ at: Date }>(
    'SELECT closed_at AS at FROM complaint WHERE id = $1',
    [x],
  );
  await reopened(r1, x);
  await untilFact(x, 'OPEN', 8);
  await done(pa, x, 'reject', { reason: 'SPAM', comment: note('Not a problem') });
  await untilFact(x, 'REJECTED', 9);
  expect(await factOf(x)).toMatchObject({
    ...{ city_id: city.id, first_unit_id: roads.id, unit_id: lights.id, is_overdue: false },
    ...{ submitted_at: atClosing?.created_at, rejected_unit_id: lights.id },
  });
  const closings = await closingsOf(x);
  expect(closings).toEqual([
    {
      ...{ complaint_id: x, resolution_no: 1, unit_id: lights.id, district_id: districtId(NORTH) },
      ...{ sla_started_at: atClosing?.sla_started_at, due_at: atClosing?.due_at },
      ...{ closed_at: closing?.at, reopened_at: expect.any(Date) },
    },
  ]);

  await setRoute(ROADS, SOUTH, null);
  const y = await report(r1, ROADS, SOUTH);
  await untilFact(y, 'OPEN', 1);
  expect(await factOf(y)).toMatchObject({ first_unit_id: null, unit_id: null });
  await setRoute(ROADS, SOUTH, roadsSouth.id);
  await done(pa, y, 'transfer', {
    ...{ categoryId: (await routing(ROADS)).id, districtId: districtId(SOUTH) },
    comment: note('Send on'),
  });
  await untilFact(y, 'OPEN', 2);
  expect(await factOf(y)).toMatchObject({
    ...{ first_unit_id: roadsSouth.id, unit_id: roadsSouth.id, is_overdue: false },
    submitted_at: (await timesOf(y))?.created_at,
  });

  const z = await report(r1, ROADS, NORTH);
  await untilFact(z, 'OPEN', 1);
  expect((await factOf(z))?.is_overdue).toBe(false);
  await complaintRows(`UPDATE complaint SET due_at = now() - interval '1 second' WHERE id = $1`, [
    z,
  ]);
  await expect.poll(async () => (await factOf(z))?.is_overdue, { timeout: 60_000 }).toBe(true);
  expect(await factOf(z)).toMatchObject({
    ...{ state: 'OPEN', submitted_at: (await timesOf(z))?.created_at },
  });
});
