import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAction } from '../../../../src/domain/staff-access.ts';
import { CITY_A, DISTRICT, Harness, KE, REASON, type Instance } from '../../harness.ts';
import { Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
let catalog: HttpFaultProxy;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  catalog = await new HttpFaultProxy(h.catalog.url).up();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ catalogUrl: catalog.url, mediaUrl: media.url });
  given = new Prepared(h, service);
});
afterAll(async () => {
  await h.end();
  await Promise.all([catalog.down(), media.down()]);
});

test('AC-12 DF-4 MT-1: a decision never makes a version old that somebody has read', async () => {
  const [first, second, third] = [await given.w(), await given.w(), await given.c()];
  const { ex1 } = given;
  const versionOf = async (id: string) => (await service.card(ex1, id)).body.version;
  const [v1, v2] = [await versionOf(first.id), await versionOf(second.id)];
  const v3 = (await service.ownPage(third.author, third.id)).body.version;
  for (const { id, f1, f2 } of [first, second, third]) {
    const files = [f1, f2].map((it, index) => ({ id: it, hidden: index === 0 }));
    await h.decided(service, given.pa, id, { text: 'SHOW', files });
  }
  expect([await versionOf(first.id), await versionOf(second.id)]).toEqual([v1, v2]);
  expect(await versionOf(third.id)).toBe(v3);

  const taken = await service.act(ex1, first.id, 'take', { version: v1 });
  expect(taken.status).toBe(200);
  const evidenceMediaIds = [await h.photo(ex1)];
  const { version } = taken.body;
  const closed = await service.act(ex1, first.id, 'close', { version, evidenceMediaIds });
  expect(closed.status).toBe(200);
  const reject = { version: v2, reason: 'SPAM', comment: 'x' };
  expect((await service.act(ex1, second.id, 'reject', reject)).status).toBe(200);
  const body = { version: v3, reason: REASON };
  expect((await service.reopen(third.author, third.id, body)).status).toBe(200);
  for (const { id, f2 } of [first, third]) {
    const { files, page } = await publicView(service, id);
    expect([files, page.notShown]).toEqual([[f2], { content: 'FILES' }]);
  }
});

type Made = Awaited<ReturnType<Prepared['w']>>;
const act = (name: StaffAction, body: object = {}) => {
  return async ({ id }: Made) => {
    const photo = name === 'close' ? { evidenceMediaIds: [await h.photo(given.ex1)] } : {};
    const wish = { version: await h.version(id), ...body, ...photo };
    return () => service.act(given.ex1, id, name, wish);
  };
};
/** The last call before an action saves. It holds the complaint once before, to check it. */
const lastCall = (name: string) => {
  if (name === 'take') return null;
  if (name === 'close') return media.holdAnswer('/internal/media/attachments');
  return catalog.holdAnswer(`/internal/cities/${CITY_A}/submission-rules`);
};
const reopen = async ({ id, author }: Made) => {
  const version = await h.version(id);
  return () => service.reopen(author, id, { version, reason: REASON });
};
const MOVE = { categoryId: KE, districtId: DISTRICT, comment: 'x' };
const actions: [string, 'open' | 'taken' | 'closed', typeof reopen, string][] = [
  ['take', 'open', act('take'), 'IN_PROGRESS'],
  ['transfer', 'open', act('transfer', MOVE), 'OPEN'],
  ['close', 'taken', act('close'), 'CLOSED'],
  ['reject', 'taken', act('reject', { reason: 'SPAM', comment: 'x' }), 'REJECTED'],
  ['reopen', 'closed', reopen, 'OPEN'],
];
const cases = actions.flatMap(([name, state, prepare, status]) =>
  (['decision', 'action'] as const).map((first) => ({ name, state, prepare, status, first })),
);

test.each(cases)(
  'AC-12 MT-2 S8: a decision and "$name" keep the effect of each other, $first first',
  async ({ name, state, prepare, status, first }) => {
    const made = await (state === 'closed' ? given.c() : given.w());
    const { id } = made;
    if (state === 'taken') await h.done(service, given.ex1, id, 'take');
    const send = await prepare(made);
    const decision = { moderationVersion: 0, ...(await h.showAll(id)) };
    const decide = () => service.moderate(given.pa, id, decision);
    const before = await h.trace(id);
    const gate = first === 'action' ? lastCall(name) : null;
    const early = gate && send();
    await gate?.arrived();
    const row = await h.hold(id);
    gate?.release();
    const one = early ?? (first === 'decision' ? decide() : send());
    await row.waiting(1);
    const other = first === 'decision' ? send() : decide();
    await row.waiting(2);
    await row.release();
    const answers = [(await one).status, (await other).status];
    // Only a rejection that comes first leaves nothing to decide.
    const isTooLate = name === 'reject' && first === 'action';
    expect(answers).toEqual([200, isTooLate ? 409 : 200]);
    const after = await h.trace(id);
    expect(after.complaint).toMatchObject({
      ...{ status, version: (before.complaint.version as number) + 1 },
      moderation_version: isTooLate ? 0 : 1,
    });
    const added = after.log.slice(before.log.length).map(({ action }) => action);
    const order = first === 'decision' ? ['moderate', name] : [name, 'moderate'];
    expect(added).toEqual(isTooLate ? [name] : order);
    expect(after.complaint.moderation_status === 'PENDING').toBe(isTooLate);
  },
);
