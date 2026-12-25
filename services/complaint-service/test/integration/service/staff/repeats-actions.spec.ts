import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import {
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
const [ex1, pa] = [staff(), portalAdmin()];
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const TRANSFER = { categoryId: KE, districtId: DISTRICT, comment: 'електрика' };
const REJECT = { reason: 'DUPLICATE', comment: 'Same as another' };
const cases: [string, typeof ex1, StaffAction, object, boolean][] = [
  ['take', ex1, 'take', {}, false],
  ['release', ex1, 'release', { comment: 'a' }, true],
  ['return', pa, 'release', { comment: 'a' }, true],
  ['transfer', ex1, 'transfer', TRANSFER, false],
  ['reject', ex1, 'reject', REJECT, true],
];

test.each(cases)(
  'AC-16 CMP-09 DF-01: "%s" sent twice at once and again happens once',
  async (name, actor, action, body, needsWork) => {
    const id = await (needsWork ? h.taken(service, ex1) : h.complaint(service, resident()));
    const version = await h.version(id);
    const before = await h.trace(id);
    const send = () => service.act(actor, id, action, { version, ...body });
    const row = await h.hold(id);
    const both = [send(), send()];
    await row.waiting(2);
    await row.release();
    const answers = [...(await Promise.all(both)), await send()];
    // Also without the services that the first request needed.
    h.catalog.mode = 'fails';
    answers.push(await send());
    h.catalog.mode = 'answers';
    for (const answer of answers) {
      expect(answer.status).toBe(200);
      expect(answer.body).toEqual({ ...answers[0]?.body, id, version: version + 1 });
    }
    const after = await h.trace(id);
    expect(after.log).toHaveLength(before.log.length + 1);
    expect(after.log.at(-1)?.action).toBe(name);
    expect(after.events).toHaveLength(before.events.length + 1);
    if (action === 'transfer') expect((await service.card(ex1, id)).status).toBe(404);
  },
);

test('AC-17 LIF-04 DF-01: other content or somebody else with an old version is a conflict', async () => {
  const id = await h.taken(service, ex1);
  await h.done(service, ex1, id, 'release', { version: 2, comment: 'a' });
  const before = await h.trace(id);
  const late = [
    await service.act(ex1, id, 'release', { version: 2, comment: 'b' }),
    await service.act(ex1, id, 'release', { version: 2 }),
    await service.act(staff(), id, 'take', { version: 1 }),
    await service.act(staff(), id, 'take', { version: 2 }),
    await service.act(pa, id, 'release', { version: 2, comment: 'a' }),
    // From the future, too.
    await service.act(ex1, id, 'take', { version: 4 }),
  ];
  for (const reply of late) {
    expect([reply.status, problem(reply).code]).toEqual([409, 'VERSION_CONFLICT']);
  }
  expect(await h.trace(id)).toEqual(before);
});

test('AC-16 spec 4.4: a repeat answers what was saved, whatever has happened since', async () => {
  const id = await h.taken(service, ex1);
  await h.done(service, ex1, id, 'release', { version: 2 });
  await h.done(service, staff(), id, 'take', { version: 3 });
  const before = await h.trace(id);
  const { status, body } = await service.act(ex1, id, 'release', { version: 2, comment: ' ' });
  expect([status, body]).toEqual([200, { id, status: 'OPEN', version: 3 }]);
  expect(await h.trace(id)).toEqual(before);
});
