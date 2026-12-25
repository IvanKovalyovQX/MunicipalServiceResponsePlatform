import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  DISTRICT,
  Harness,
  K,
  resident,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-14 LIF-03 LIF-10: taking makes the caller the assignee, with one entry and one event', async () => {
  const ex1 = staff({ revision: 4 });
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const { status, body } = await service.act(ex1, id, 'take', { version: 1 });
  expect([status, body]).toEqual([200, { id, status: 'IN_PROGRESS', version: 2 }]);

  const after = await h.trace(id);
  expect(after.complaint).toEqual({
    ...before.complaint,
    ...{ status: 'IN_PROGRESS', version: 2, assignee_id: ex1.accountId, assignee_revision: 4 },
  });
  expect(after.log.slice(1)).toEqual([
    {
      ...{ action: 'take', actor_type: 'STAFF', actor_id: ex1.accountId },
      ...{ from_status: 'OPEN', to_status: 'IN_PROGRESS', payload: { version: 2 } },
    },
  ]);
  const place = { cityId: CITY_A, districtId: DISTRICT, categoryId: K, unitId: UNIT };
  expect(after.events.slice(1)).toEqual([
    { type: 'complaint.taken.v1', payload: { complaintId: id, ...place, version: 2 } },
  ]);
});

test('AC-02 AC-05 spec 4.2: the role comes before the body, and the body before the complaint', async () => {
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const post = (actor: ReturnType<typeof staff>, body: object) =>
    service.act(actor, id, 'take', body);
  expect((await post(staff({ role: 'CONTROLLER', unitIds: [] }), {})).status).toBe(403);
  for (const body of [
    {},
    { version: 0 },
    { version: '1' },
    { version: 1.5 },
    { version: 2 ** 31 },
    { version: 1, assigneeId: id },
  ]) {
    expect((await post(staff(), body)).status, JSON.stringify(body)).toBe(400);
  }
  expect(await h.trace(id)).toEqual(before);
});
