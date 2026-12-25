import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { HttpFaultProxy } from '@msrp/test-kit';
import { Harness, type Instance } from '../../harness.ts';
import { linked, Prepared, publicView } from '../../prepared.ts';

const ATTACH = '/internal/media/attachments';
let h: Harness;
let service: Instance;
let given: Prepared;
let media: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  service = await h.instance({ mediaUrl: media.url });
  given = new Prepared(h, service);
});
afterAll(async () => {
  await h.end();
  await media.down();
});

test('AC-30 D-07 HIS-04: evidence of every closing stays, unless it is hidden', async () => {
  const { ex1, pa } = given;
  const { id, author, f1, f2 } = await given.shown(given.w());
  const read = async () => {
    const [seen, { body: own }, { body: card }] = await Promise.all([
      publicView(service, id),
      service.ownPage(author, id),
      service.card(ex1, id),
    ]);
    return { seen, own, card };
  };
  /** The three readers, and what the history counts, which are only resolved complaints. */
  const expectRounds = async (evidence: string[], earlier: string[][], publicEarlier = earlier) => {
    const { seen, own, card } = await read();
    expect([seen.evidence, seen.earlier]).toEqual([evidence, publicEarlier]);
    expect(seen.page).not.toMatchObject({ earlierEvidence: [] });
    const isResolved = seen.page.status === 'CLOSED';
    expect(seen.item?.evidenceCount).toBe(isResolved ? evidence.length : undefined);
    for (const answer of [own, card]) {
      expect(linked(answer.evidence)).toEqual(evidence);
      expect(answer.earlierEvidence.map(({ files }) => linked(files))).toEqual(earlier);
    }
    return { seen, own, card };
  };
  const closedAt: string[] = [];
  const close = async (comment?: string) => {
    const photo = await h.closed(service, ex1, id, comment === undefined ? {} : { comment });
    closedAt.unshift((await service.page(id)).body.closedAt ?? '');
    return photo;
  };

  await expectRounds([], []);
  const e1 = await close('c1');
  await expectRounds([e1], []);
  await h.reopened(service, author, id, { reason: 'r1' });
  await expectRounds([], [[e1]]);
  await h.done(service, ex1, id, 'take');
  await expectRounds([], [[e1]]);
  await h.done(service, ex1, id, 'release');
  const e2 = await close('c2');
  await expectRounds([e2], [[e1]]);
  await h.reopened(service, author, id, { reason: 'r2' });
  const { seen, own, card } = await expectRounds([], [[e2], [e1]]);
  expect(seen.page.earlierEvidence?.map((round) => round.closedAt)).toEqual(closedAt);
  expect(own.earlierEvidence).toMatchObject([
    { closedAt: closedAt[0], closingComment: 'c2', reopenReason: 'r2' },
    { closedAt: closedAt[1], closingComment: 'c1', reopenReason: 'r1' },
  ]);
  expect(card.earlierEvidence.map(({ closingComment }) => closingComment)).toEqual(['c2', 'c1']);
  expect(seen.all).not.toMatch(/"(c1|c2|r1|r2)"/);

  const hide = { files: [{ id: e1, hidden: true }], comment: 'x' };
  await h.decided(service, pa, id, hide);
  const hidden = await expectRounds([], [[e2], [e1]], [[e2]]);
  expect(hidden.seen.all).not.toContain(e1);
  expect(hidden.seen.page.notShown).toEqual({ evidence: 'SOME' });
  const e3 = await close();
  await expectRounds([e3], [[e2], [e1]], [[e2]]);

  // The jobs that free and delete files find something to do, and none of these.
  const aged = await h.photo(ex1, { expiresAt: new Date(Date.now() - 1_000) });
  await vi.waitUntil(async () => (await h.mediaRow(aged)).deleted_at !== null, {
    ...{ timeout: 20_000, interval: 100 },
  });
  const other = await h.taken(service, ex1);
  const [lost, used] = [await h.photo(ex1), await h.photo(ex1)];
  media.dropAnswer(ATTACH);
  const failed = await h.act(service, ex1, other, 'close', { evidenceMediaIds: [lost] });
  expect([failed.status, (await h.mediaRow(lost)).complaint_id]).toEqual([502, other]);
  await h.done(service, ex1, other, 'close', { evidenceMediaIds: [used] });
  await service.service.releaseEvidence();
  expect((await h.mediaRow(lost)).complaint_id).toBeNull();
  for (const file of [e1, e2, e3, f1, f2]) {
    const row = { complaint_id: id, expires_at: null, deleted_at: null };
    expect(await h.mediaRow(file)).toMatchObject(row);
  }
  const last = await expectRounds([e3], [[e2], [e1]], [[e2]]);
  for (const { file } of last.own.earlierEvidence.flatMap(({ files }) => files)) {
    expect((await fetch(file?.url ?? '')).status).toBe(200);
  }
});
