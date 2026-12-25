import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, type Instance } from '../../harness.ts';
import { linked, Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-29 LIF-05 LIF-09 invariant 1: a new closing needs a file of its own', async () => {
  const { id, author, e1 } = await given.c();
  const { ex1 } = given;
  await h.reopened(service, author, id);
  await h.done(service, ex1, id, 'take');
  const before = await h.trace(id);
  const close = (evidenceMediaIds: string[]) =>
    h.act(service, ex1, id, 'close', { evidenceMediaIds });
  const refused = await close([e1]);
  expect([refused.status, problem(refused).errors]).toEqual([
    404,
    [{ field: 'evidenceMediaIds[0]', reason: 'FILE_UNAVAILABLE' }],
  ]);
  expect((await close([])).status).toBe(422);
  expect(await h.trace(id)).toEqual(before);

  const e2 = await h.photo(ex1);
  const now = new Date();
  h.clock.set(now);
  expect((await close([e2])).status).toBe(200);
  h.clock.set(null);
  const seen = await publicView(service, id);
  expect([seen.page.status, seen.evidence, seen.earlier]).toEqual(['CLOSED', [e2], [[e1]]]);
  const own = (await service.ownPage(author, id)).body;
  expect(own.reopenUntil).toBe(new Date(now.getTime() + 168 * 3_600_000).toISOString());
  expect(linked(own.evidence)).toEqual([e2]);
  expect((await h.trace(id)).complaint.resolution_no).toBe(2);
});
