import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import {
  DISTRICT,
  Harness,
  KE,
  portalAdmin,
  resident,
  staff,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'test'; END $$`);
});
afterAll(() => h.end());

const REJECT = { reason: 'SPAM', comment: 'x' };
const MOVE = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
const cases: [string, typeof ex1, StaffAction, boolean, object][] = [
  ['take', ex1, 'take', false, {}],
  ['release', ex1, 'release', true, {}],
  ['return', portalAdmin(), 'release', true, { comment: 'x' }],
  ['transfer', ex1, 'transfer', true, MOVE],
  ['reject', ex1, 'reject', false, REJECT],
  ['close', ex1, 'close', true, {}],
];

test.each(cases)(
  'AC-67 LIF-10 invariant 6: "%s" saves everything or nothing',
  async (_name, actor, action, isTaken, body) => {
    const id = await (isTaken ? h.taken(service, ex1) : h.complaint(service, resident()));
    const photo = action === 'close' ? await h.photo(ex1) : null;
    const wish = { ...body, ...(photo && { evidenceMediaIds: [photo] }) };
    const before = await h.trace(id);
    for (const table of ['complaint_log', 'outbox', ...(photo ? ['complaint_media'] : [])]) {
      await h.rows(
        `CREATE TRIGGER fails BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION fail()`,
      );
      const { status } = await h.act(service, actor, id, action, wish);
      await h.rows(`DROP TRIGGER fails ON ${table}`);
      expect(status, table).toBe(503);
      expect(await h.trace(id)).toEqual(before);
    }
    expect((await h.act(service, actor, id, action, wish)).status).toBe(200);
    const after = await h.trace(id);
    expect(after.log).toHaveLength(before.log.length + 1);
    expect(after.events).toHaveLength(before.events.length + 1);
  },
);

test('AC-67 STF-06: a mass return that fails half way is repeated as a whole', async () => {
  const person = staff();
  const ids = [
    await h.taken(service, person),
    await h.taken(service, person),
    await h.taken(service, person),
  ].sort();
  const before = await Promise.all(ids.map(h.trace.bind(h)));
  await h.rows(`CREATE FUNCTION fail_one() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN IF NEW.complaint_id = '${ids[1]}' THEN RAISE EXCEPTION 'test'; END IF;
    RETURN NEW; END $$`);
  await h.rows(`CREATE TRIGGER fails BEFORE INSERT ON complaint_log
    FOR EACH ROW EXECUTE FUNCTION fail_one()`);
  const blocked = h.access(person, { revision: 2, active: false });
  await expect(service.service.receiveStaff(blocked)).rejects.toThrow('test');
  expect(await Promise.all(ids.map(h.trace.bind(h)))).toEqual(before);
  expect(await h.isProcessed(blocked.eventId)).toBe(false);
  await h.rows('DROP TRIGGER fails ON complaint_log');

  await service.service.receiveStaff(blocked);
  await service.service.receiveStaff(blocked);
  for (const id of ids) {
    const { complaint, log, events } = await h.trace(id);
    expect(complaint).toMatchObject({ status: 'OPEN', assignee_id: null, version: 3 });
    expect(log.map(({ action }) => action)).toEqual(['submit', 'take', 'release']);
    expect(events.map(({ type }) => type).at(-1)).toBe('complaint.released.v1');
    expect(events).toHaveLength(3);
  }
});
