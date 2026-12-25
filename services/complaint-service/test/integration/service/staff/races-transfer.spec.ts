import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import {
  CITY_A,
  DISTRICT,
  Harness,
  KE,
  portalAdmin,
  resident,
  staff,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
let catalog: HttpFaultProxy;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  catalog = await new HttpFaultProxy(h.catalog.url).up();
  service = await h.instance({ catalogUrl: catalog.url });
});
afterAll(async () => {
  await h.end();
  await catalog.down();
});

const RULES = `/internal/cities/${CITY_A}/submission-rules`;
const cases: [StaffAction, boolean, object][] = [
  ['take', false, {}],
  ['release', true, {}],
  ['reject', false, { reason: 'SPAM', comment: 'x' }],
  ['reject', true, { reason: 'SPAM', comment: 'x' }],
  ['close', true, {}],
];

test.each(cases)(
  'AC-66 ROLE-02 LIF-04: "%s" that waits for a transfer finds the complaint gone (taken: %s)',
  async (action, isTaken, body) => {
    const id = await (isTaken ? h.taken(service, ex1) : h.complaint(service, resident()));
    const version = await h.version(id);
    const photo = action === 'close' ? await h.photo(ex1) : null;
    const wish = { version, ...body, ...(photo && { evidenceMediaIds: [photo] }) };
    // The transfer has been checked and has its unit. Only saving is left.
    const gate = catalog.holdAnswer(RULES);
    const move = { version, categoryId: KE, districtId: DISTRICT, comment: 'x' };
    const transfer = service.act(portalAdmin(), id, 'transfer', move);
    await gate.arrived();
    const row = await h.hold(id);
    gate.release();
    await row.waiting(1);
    const late = service.act(ex1, id, action, wish);
    await row.waiting(2);
    await row.release();
    expect((await transfer).status).toBe(200);
    const after = await h.trace(id);
    expect((await late).status).toBe(404);
    expect(await h.trace(id)).toEqual(after);
    expect(after.complaint).toMatchObject({ status: 'OPEN', unit_id: UNIT_E, assignee_id: null });
    expect(after.log.at(-1)?.action).toBe('transfer');
    if (photo) expect((await h.mediaRow(photo)).complaint_id).toBeNull();
  },
);

test('AC-66 ROLE-02: who has lost the unit cannot finish, also before the event arrives', async () => {
  const id = await h.taken(service, ex1);
  const photo = await h.photo(ex1);
  const before = await h.trace(id);
  // Signed in again, with the new access. No event has told this service about it.
  const changed = { ...ex1, unitIds: [UNIT_E], revision: 2 };
  const answers = [
    await h.act(service, changed, id, 'release'),
    await h.act(service, changed, id, 'close', { evidenceMediaIds: [photo] }),
  ];
  expect(answers.map(({ status }) => status)).toEqual([404, 404]);
  expect(await h.trace(id)).toEqual(before);
  expect((await h.mediaRow(photo)).complaint_id).toBeNull();
});
