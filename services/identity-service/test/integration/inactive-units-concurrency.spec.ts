import { afterAll, beforeAll, expect, test } from 'vitest';
import { CITY_A, Harness, unitOf } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

const [ACTIVE, INACTIVE] = [unitOf(CITY_A, 2).id, unitOf(CITY_A, 8).id];

test.each([
  ['names it', { role: 'EXECUTOR', unitIds: [ACTIVE, INACTIVE] }],
  ['changes nothing', { role: 'EXECUTOR' }],
])('AC-24 D-02 DF-12: a late save that %s does not bring a removed unit back', async (_l, late) => {
  h.catalog.reset();
  const person = await h.staff('EXECUTOR', CITY_A, { unitIds: [ACTIVE, INACTIVE] });
  const [one, two] = [
    await h.signedIn(await h.staff('PORTAL_ADMIN')),
    await h.signedIn(await h.staff('PORTAL_ADMIN')),
  ];
  h.catalog.inactive.add(INACTIVE);
  let release: () => void = () => undefined;
  const isReached = new Promise<void>((reached) => {
    const isReleased = new Promise<void>((resolve) => (release = resolve));
    h.catalog.beforeAnswer = () => {
      h.catalog.beforeAnswer = () => Promise.resolve();
      reached();
      return isReleased;
    };
  });
  const path = `/staff/accounts/${person.id}/role`;
  const slow = one.call('PUT', path, late);
  await isReached;
  await two.call('PUT', path, { role: 'EXECUTOR', unitIds: [ACTIVE] }, 200);
  release();
  const { status, body } = await slow;
  // Without a list of units, the late save means the units of now.
  if ('unitIds' in late) {
    expect([status, body.errors]).toEqual([400, [{ field: 'unitIds', reason: 'INVALID' }]]);
  } else expect(status).toBe(200);
  const rows = await h.rows(`SELECT unit_id FROM staff_role WHERE staff_id = '${person.id}'`);
  expect(rows).toEqual([{ unit_id: ACTIVE }]);
});
