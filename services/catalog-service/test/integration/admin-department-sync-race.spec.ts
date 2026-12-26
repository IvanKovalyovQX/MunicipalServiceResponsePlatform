import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, closeGate, GREEN, unitsIn, waitingOr } from './admin-support.ts';
import { A, cities, east, Harness, ids, north, west, type Instance } from './harness.ts';

/** An admin and a run of the synchronisation at the same time (spec 4.2). */
let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const publish = (...districts: ReturnType<typeof north>[]) => {
  h.geo.cities = [{ id: A, districts }, ...cities().slice(1)];
};
const EVERYWHERE = ['East District', 'North District', 'West District'];
const add = () => pl.postDepartment({ name: GREEN });

/** Each department that is not deleted has one unit in every district. */
async function expectComplete() {
  expect((await h.sync(service)).outcome).toBe('APPLIED');
  const items = (await pl.departments()).body.items as { id: string }[];
  expect(items.length).toBeGreaterThan(0);
  for (const { id } of items) expect(Object.keys(await unitsIn(h, id))).toEqual(EVERYWHERE);
}

test('stage1-admin-departments AC-04(a) D-10: an addition that is first is seen by the run', async () => {
  publish(west(), east(), north());
  const open = await closeGate(h, 'catalog_audit_log');
  const reply = add();
  await waitingOr(h, 1, open);
  const run = h.sync(service);
  await waitingOr(h, 2, open);
  await open();
  expect((await run).outcome).toBe('APPLIED');
  const { status, body } = await reply;
  expect(status).toBe(201);
  expect(Object.keys(await unitsIn(h, body.id as string))).toEqual(EVERYWHERE);
  await expectComplete();
});

test('stage1-admin-departments AC-04(a) D-10: an addition after the run sees the new district', async () => {
  publish(west(), east(), north());
  const open = await closeGate(h, 'unit');
  const run = h.sync(service);
  await waitingOr(h, 1, open);
  const reply = add();
  await waitingOr(h, 2, open);
  await open();
  expect((await run).outcome).toBe('APPLIED');
  const { status, body } = await reply;
  expect(status).toBe(201);
  expect(Object.keys(await unitsIn(h, body.id as string))).toEqual(EVERYWHERE);
  await expectComplete();
});

test('stage1-admin-departments AC-04(b) D-10: an addition beside a run that brings a district back', async () => {
  publish(west(), east(), north());
  await h.sync(service);
  publish(west(), east());
  await h.sync(service);
  publish(west(), east(), north());
  const open = await closeGate(h, 'district', 'UPDATE');
  const run = h.sync(service);
  await waitingOr(h, 1, open);
  // It does not wait: the run has not touched the city.
  const { status, body } = await add();
  await open();
  expect(status).toBe(201);
  expect((await run).outcome).toBe('APPLIED');
  const units = await unitsIn(h, body.id as string);
  expect(Object.keys(units)).toEqual(EVERYWHERE);
  expect(ids(await service.units())).toContain(units['North District']);
  await expectComplete();
});

test('stage1-admin-departments AC-04(c) D-14: a deletion after a run that adds a district', async () => {
  const green = await pl.addedDepartment();
  publish(west(), east(), north());
  const open = await closeGate(h, 'unit');
  const run = h.sync(service);
  await waitingOr(h, 1, open);
  const reply = pl.deleteDepartment(green.id, 1);
  await waitingOr(h, 2, open);
  await open();
  expect((await run).outcome).toBe('APPLIED');
  expect((await reply).status).toBe(204);
  await expectComplete();
  const units = Object.values(await unitsIn(h, green.id));
  const internal = (await service.allUnits()).body.items ?? [];
  const closed = internal.filter(({ id }) => units.includes(id as string));
  expect(closed.map(({ active }) => active)).toEqual(units.map(() => false));
  expect(await h.rows('SELECT 1 FROM routing_rule WHERE unit_id = ANY($1)', [units])).toEqual([]);
});
