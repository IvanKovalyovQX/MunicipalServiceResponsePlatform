import type { StaffActor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { introspect } from '../../src/application/sessions.ts';
import { CITY_A, CITY_B, Harness, unitOf, type Browser, type TestStaff } from './harness.ts';

let h: Harness;
let platform: Browser;
beforeAll(async () => {
  h = await Harness.create();
  platform = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
});
afterAll(() => h.close());

const act = (person: TestStaff, action: string, status = 200) =>
  platform.post(`/staff/accounts/${person.id}/${action}`, {}, status);
const setRole = (person: TestStaff, body: object, status = 200) =>
  platform.call('PUT', `/staff/accounts/${person.id}/role`, body, status);

interface Row extends Record<string, unknown> {
  readonly type: string;
  readonly payload: { readonly revision: number };
}
const events = ({ id }: TestStaff) =>
  h.rows<Row>(`SELECT type, payload FROM outbox WHERE payload->>'staffId' = '${id}' ORDER BY id`);
const accessEvents = async (person: TestStaff) =>
  (await events(person)).filter(({ type }) => type === 'staff.access-changed.v1');

test('AC-38 AC-39 STF-06: every change of the access is told as a whole, with a growing revision', async () => {
  const person = await h.staff('EXECUTOR');
  const units = [unitOf(CITY_A).id, unitOf(CITY_A, 6).id];
  await act(person, 'block');
  await act(person, 'unblock');
  await setRole(person, { role: 'EXECUTOR', unitIds: units });
  await setRole(person, { role: 'CONTROLLER' });
  await setRole(person, {
    ...{ role: 'EXECUTOR', cityId: CITY_B.city.id, unitIds: [unitOf(CITY_B).id] },
  });
  const base = { staffId: person.id, active: true, role: 'EXECUTOR', cityId: CITY_A.city.id };
  const unitIds = [unitOf(CITY_A).id];
  const told = (await accessEvents(person)).map(({ payload }) => payload);
  expect(told).toEqual([
    { ...base, revision: 2, active: false, unitIds },
    { ...base, revision: 3, unitIds },
    { ...base, revision: 4, unitIds: expect.arrayContaining(units) as string[] },
    { ...base, revision: 5, role: 'CONTROLLER', unitIds: [] },
    { ...base, revision: 6, cityId: CITY_B.city.id, unitIds: [unitOf(CITY_B).id] },
  ]);
  // The event that other services know already stays as it was.
  const blocked = (await events(person)).filter(({ type }) => type === 'staff.blocked.v1');
  expect(blocked.map(({ payload }) => payload)).toEqual([{ staffId: person.id }]);
});

test('AC-40: a 2FA reset and a refused change tell nothing', async () => {
  const person = await h.staff('EXECUTOR');
  await act(person, '2fa-reset');
  await act(person, 'unblock', 409);
  await setRole(person, { role: 'EXECUTOR', unitIds: [] }, 400);
  expect(await events(person)).toEqual([]);
  expect(await h.rows(`SELECT revision FROM staff WHERE id = '${person.id}'`)).toEqual([
    { revision: 1 },
  ]);
});

test('AC-44 STF-06: the assertion carries the revision that belongs to its role and units', async () => {
  const person = await h.staff('EXECUTOR');
  const session = await h.signedIn(person);
  const token = session.cookies.get('__Host-msrp_staff') ?? '';
  const read = async () => (await introspect(h.context, token, 'STAFF')) as StaffActor;
  expect(await read()).toMatchObject({ revision: 1, role: 'EXECUTOR' });
  await setRole(person, { role: 'CONTROLLER' });
  expect(await read()).toMatchObject({ revision: 2, role: 'CONTROLLER', unitIds: [] });

  // While the role keeps changing, no reading mixes two states.
  let changing = true;
  const readings = (async () => {
    const seen: StaffActor[] = [];
    while (changing) seen.push(await read());
    return seen;
  })();
  for (let turn = 0; turn < 10; turn += 1) {
    await setRole(person, { role: 'EXECUTOR', unitIds: [unitOf(CITY_A).id] });
    await setRole(person, { role: 'CONTROLLER' });
  }
  changing = false;
  const seen = await readings;
  expect(new Set(seen.map(({ revision }) => revision)).size).toBeGreaterThan(3);
  for (const { revision = 0, role, unitIds } of seen) {
    const isExecutor = revision % 2 === 1;
    expect([role, unitIds.length]).toEqual(isExecutor ? ['EXECUTOR', 1] : ['CONTROLLER', 0]);
  }
});

test('S9 invariant 6: when the event cannot be stored, nobody is blocked or changed', async () => {
  const [active, blocked] = [await h.staff('EXECUTOR'), await h.staff('EXECUTOR')];
  await act(blocked, 'block');
  const state = () =>
    h.rows(`SELECT s.*, r.role, r.unit_id FROM staff s JOIN staff_role r ON r.staff_id = s.id
            WHERE s.id IN ('${active.id}', '${blocked.id}') ORDER BY s.id`);
  const before = await state();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  await h.rows(`CREATE FUNCTION refuse() RETURNS trigger LANGUAGE plpgsql AS
                $$ BEGIN RAISE EXCEPTION 'refused'; END $$`);
  await h.rows(`CREATE TRIGGER refuse BEFORE INSERT ON outbox FOR EACH ROW
                WHEN (NEW.type = 'staff.access-changed.v1') EXECUTE FUNCTION refuse()`);
  await act(active, 'block', 500);
  await act(blocked, 'unblock', 500);
  await setRole(active, { role: 'CONTROLLER' }, 500);
  await h.rows('DROP TRIGGER refuse ON outbox');
  vi.restoreAllMocks();
  expect(await state()).toEqual(before);
});
