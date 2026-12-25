import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, TEXT, type Instance } from '../../harness.ts';
import { Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-10 PRV-04 MT-3 DF-8: a decision can be changed in every status but rejected', async () => {
  const { id, author, f1, f2 } = await given.shown(given.w());
  const change = async (body: object, version: number) => {
    const reply = await h.decide(service, given.pa, id, body);
    expect([reply.status, reply.body]).toEqual([200, { id, moderationVersion: version }]);
  };
  const steps: [string, () => Promise<unknown>][] = [
    ['OPEN', () => Promise.resolve()],
    ['IN_PROGRESS', () => h.done(service, given.ex1, id, 'take')],
    [
      'CLOSED',
      async () =>
        h.done(service, given.ex1, id, 'close', { evidenceMediaIds: [await h.photo(given.ex1)] }),
    ],
    ['OPEN', () => h.reopened(service, author, id)],
  ];
  let version = 1;
  for (const [status, step] of steps) {
    await step();
    await change({ text: 'HIDE' }, ++version);
    let seen = await publicView(service, id);
    expect(seen.page).toMatchObject({ status, notShown: { content: 'DESCRIPTION' } });
    expect([seen.page.description, seen.files]).toEqual([undefined, [f1, f2]]);
    await change({ text: 'SHOW' }, ++version);
    await change({ files: [{ id: f2, hidden: true }] }, ++version);
    seen = await publicView(service, id);
    expect([seen.page.description, seen.files]).toEqual([TEXT, [f1]]);
    await change({ files: [{ id: f2, hidden: false }] }, ++version);
    seen = await publicView(service, id);
    expect([seen.files, seen.page.notShown]).toEqual([[f1, f2], undefined]);
    expect((await service.waitingList(given.pa)).body.items).toEqual([]);
  }

  const reject = { reason: 'SPAM', comment: 'x' };
  await h.done(service, given.ex1, id, 'reject', reject);
  const before = await h.trace(id);
  const refused = await h.decide(service, given.pa, id, { text: 'HIDE' });
  expect([refused.status, problem(refused).code]).toEqual([409, 'INVALID_TRANSITION']);
  expect(await h.trace(id)).toEqual(before);
});
