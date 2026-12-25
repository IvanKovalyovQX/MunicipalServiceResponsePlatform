import { afterAll, beforeAll, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Harness, problem, type Instance } from '../../harness.ts';
import { expectUndecided, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-06 DF-2: an incomplete or wrong first decision is refused as a whole', async () => {
  const [{ id, f1, f2 }, other] = [await given.w(), await given.w()];
  const show = (...ids: string[]) => ids.map((it) => ({ id: it, hidden: false }));
  const bodies: [object, string][] = [
    [{ text: 'SHOW' }, 'files'],
    [{ files: show(f1) }, 'text'],
    [{ files: show(f1, f2) }, 'text'],
    [{ text: 'SHOW', files: show(f1) }, 'files'],
    [{}, 'text'],
    [{ files: [] }, 'text'],
    [{ text: 'SHOW', files: show(f1, f2, randomUUID()) }, 'files[2]'],
    [{ text: 'SHOW', files: show(f1, other.f1, f2) }, 'files[1]'],
    [{ text: 'SHOW', files: show(f1, f2, f1) }, 'files[2]'],
    [{ text: 'PENDING', files: show(f1, f2) }, 'text'],
    [{ text: 'SHOW', files: show(f1, f2), status: 'CLOSED' }, 'status'],
    [{ text: 'SHOW', files: [{ id: f1 }, ...show(f2)] }, 'files[0]'],
    [{ text: 'SHOW', files: [{ id: 'abc', hidden: false }, ...show(f2)] }, 'files[0]'],
    [{ text: 'SHOW', files: show(f1, f2), moderationVersion: -1 }, 'moderationVersion'],
    [{ text: 'SHOW', files: show(f1, f2), moderationVersion: '0' }, 'moderationVersion'],
  ];
  const before = await h.trace(id);
  for (const [body, field] of bodies) {
    const reply = await h.decide(service, given.pa, id, body);
    const name = JSON.stringify(body);
    expect([reply.status, problem(reply).code], name).toEqual([400, 'VALIDATION_FAILED']);
    expect(
      problem(reply).errors?.map((it) => it.field),
      name,
    ).toEqual([field]);
  }
  expect((await service.moderate(given.pa, id, { text: 'SHOW' })).status).toBe(400);
  expect(await h.trace(id)).toEqual(before);
  await expectUndecided(service, id, f1, f2);
  // The same with everything named is accepted.
  await h.decided(service, given.pa, id, { text: 'SHOW', files: show(f2, f1) });
});
