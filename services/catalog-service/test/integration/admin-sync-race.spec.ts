import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, closeGate, routesOf, text, untilWaiting } from './admin-support.ts';
import { A, cities, Harness, north, type Instance } from './harness.ts';

/** An admin and a run that adds a district, at the same time (spec 5.3). */
let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
  const [first, ...others] = cities();
  h.geo.cities = [{ id: A, districts: [...(first?.districts ?? []), north()] }, ...others];
});
afterEach(() => h.close());

const add = async () => {
  const departmentId = await pl.department('Road service');
  const body = { name: text('Лавки', 'Benches'), examples: text('Лавка', 'Bench'), departmentId };
  return () => pl.post(body);
};
const move = async () => {
  const { id, ...content } = await pl.see('Road surfacing');
  const departmentId = await pl.department('Repair service');
  return () => pl.put(id, { ...content, departmentId });
};
const everywhere = (department: string) => ({
  'East District': `${department}, East District`,
  'North District': `${department}, North District`,
  'West District': `${department}, West District`,
});

test.each([
  ['an addition', add, 201, 'Road service'],
  ['a new department', move, 200, 'Repair service'],
])('AC-04 AC-06 LIF-01: %s that is first is seen by the run', async (_, prepare, status, unit) => {
  const send = await prepare();
  // Everything is written and nothing is committed.
  const open = await closeGate(h, 'catalog_audit_log');
  const reply = send();
  await untilWaiting(h, 1).catch(async (error: unknown) => {
    await open();
    throw error;
  });
  const run = h.sync(service);
  // The run waits for the city, or it is already past the point where it looks at categories.
  await untilWaiting(h, 2).catch(() => undefined);
  await open();
  expect((await run).outcome).toBe('APPLIED');
  const { status: found, body } = await reply;
  expect(found).toBe(status);
  expect(await routesOf(h, body.id as string)).toEqual(everywhere(unit));
});

test.each([
  ['an addition', add, 201, 'Road service'],
  ['a new department', move, 200, 'Repair service'],
])('AC-04 AC-06 LIF-01: %s after the run sees the district', async (_, prepare, status, unit) => {
  const send = await prepare();
  const open = await closeGate(h, 'routing_rule');
  const run = h.sync(service);
  await untilWaiting(h, 1).catch(async (error: unknown) => {
    await open();
    throw error;
  });
  const reply = send();
  await untilWaiting(h, 2).catch(() => undefined);
  await open();
  expect((await run).outcome).toBe('APPLIED');
  const { status: found, body } = await reply;
  expect(found).toBe(status);
  expect(await routesOf(h, body.id as string)).toEqual(everywhere(unit));
});
