import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, O1, problem, resident, staff, type Instance } from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-25 LIF-07 HIS-06 HIS-07: only the author still sees a rejected complaint', async () => {
  const r1 = resident();
  const [taken, waiting] = [await h.complaint(service, r1), await h.complaint(service, r1)];
  await h.done(service, ex1, taken, 'take');
  const listed = async () => {
    const { items } = (await service.history(O1)).body;
    return items.map(({ id }) => id).filter((id) => id === taken || id === waiting);
  };
  expect(await listed()).toHaveLength(2);
  const body = { reason: 'DUPLICATE', comment: ' Same as MARKER-9 ' };
  await h.done(service, ex1, taken, 'reject', body);
  await h.done(service, staff(), waiting, 'reject', body);

  const reason = { code: 'DUPLICATE', name: { uk: 'Дублікат', en: 'Duplicate' } };
  for (const id of [taken, waiting]) {
    const { complaint, events } = await h.trace(id);
    expect(complaint).toMatchObject({ status: 'REJECTED', assignee_id: null });
    const own = (await service.ownPage(r1, id)).body;
    expect(own.rejection).toEqual({ reason, comment: 'Same as MARKER-9' });
    expect((await service.page(id)).status).toBe(404);
    const rejected = events.filter(({ type }) => type === 'complaint.rejected.v1');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.payload.reasonCode).toBe('DUPLICATE');
    expect(JSON.stringify(events)).not.toContain('MARKER-9');
  }
  expect(await listed()).toEqual([]);
});

test('AC-26 LIF-07 invariant 9: a reason of the city and a comment are needed', async () => {
  const id = await h.complaint(service, resident());
  const before = await h.trace(id);
  const ask = async (body: object) => {
    const reply = await h.act(service, ex1, id, 'reject', body);
    expect(await h.trace(id)).toEqual(before);
    const { errors } = problem(reply);
    return [reply.status, errors?.[0]?.field, errors?.[0]?.reason];
  };
  const comment = 'x';
  expect(await ask({ comment })).toEqual([400, 'reason', 'REQUIRED']);
  expect(await ask({ reason: '', comment })).toEqual([400, 'reason', 'REQUIRED']);
  expect(await ask({ reason: 'NOBODY_KNOWS', comment })).toEqual([400, 'reason', 'INVALID']);
  const { rejectionReasons } = h.catalog.settings;
  h.catalog.settings.rejectionReasons = rejectionReasons.filter(({ code }) => code !== 'SPAM');
  expect(await ask({ reason: 'SPAM', comment })).toEqual([400, 'reason', 'INVALID']);
  h.catalog.settings.rejectionReasons = rejectionReasons;
  expect(await ask({ reason: 'SPAM' })).toEqual([400, 'comment', 'REQUIRED']);
  expect(await ask({ reason: 'SPAM', comment: '   ' })).toEqual([400, 'comment', 'REQUIRED']);
  await h.catalog.stop();
  expect(await ask({ reason: 'SPAM', comment })).toEqual([502, undefined, undefined]);
  await h.catalog.start();
  expect((await h.act(service, ex1, id, 'reject', { reason: 'SPAM', comment })).status).toBe(200);
});
