import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, problem, type Instance } from '../../harness.ts';
import { entries, linked, Prepared, publicView } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

const COMMENT = 'На фото видно людину';

test('AC-11 PRV-06 D-13, invariant 1: hiding evidence needs a comment, and undoes nothing', async () => {
  const { id, author, f1, e1 } = await given.shown(given.c());
  const decide = (body: object) => h.decide(service, given.pa, id, body);
  const hide = { files: [{ id: e1, hidden: true }] };
  const before = await h.trace(id);
  const wrong = [undefined, '   ', 'x'.repeat(1001), 'a\u0000b', 'a\ud800b'];
  for (const comment of wrong) {
    const reply = await decide({ ...hide, ...(comment !== undefined && { comment }) });
    expect(reply.status, JSON.stringify(comment)?.slice(0, 20)).toBe(400);
    expect(problem(reply).errors?.map(({ field }) => field)).toEqual(['comment']);
  }
  expect(await h.trace(id)).toEqual(before);
  expect((await publicView(service, id)).evidence).toEqual([e1]);

  expect((await decide({ ...hide, comment: ` ${COMMENT} ` })).status).toBe(200);
  const hidden = await publicView(service, id);
  expect(hidden.page).toMatchObject({ status: 'CLOSED', evidence: [], files: [{}, {}] });
  expect(hidden.page.notShown).toEqual({ evidence: 'ALL' });
  expect(hidden.item?.evidenceCount).toBe(0);
  expect(hidden.all).not.toContain(e1);
  expect(hidden.all).not.toContain(COMMENT);
  const readers = [
    (await service.ownPage(author, id)).body.evidence,
    (await service.card(given.ex1, id)).body.evidence,
  ];
  for (const evidence of readers) {
    expect(linked(evidence)).toEqual([e1]);
    expect(evidence).toMatchObject([{ isHidden: true }]);
    expect((await fetch(evidence[0]?.file?.url ?? '')).status).toBe(200);
  }
  expect(JSON.stringify((await service.ownPage(author, id)).body)).not.toContain(COMMENT);

  const saved = await h.trace(id);
  const show = { files: [{ id: e1, hidden: false }] };
  const needless = [
    { files: [{ id: f1, hidden: true }], comment: COMMENT },
    { ...show, comment: COMMENT },
    // Hidden already, so there is nothing to explain.
    { ...hide, comment: COMMENT },
  ];
  for (const body of needless) {
    const reply = await decide(body);
    expect([reply.status, problem(reply).errors?.map(({ field }) => field)]).toEqual([
      400,
      ['comment'],
    ]);
  }
  expect(await h.trace(id)).toEqual(saved);

  expect((await decide(show)).status).toBe(200);
  const again = await publicView(service, id);
  expect([again.evidence, again.page.notShown]).toEqual([[e1], undefined]);
  const target = { target: 'EVIDENCE', fileId: e1 };
  const log = entries((await service.card(given.pa, id)).body, 'moderate').slice(1);
  expect(log.map(({ changes, comment }) => ({ changes, comment }))).toEqual([
    { changes: [{ ...target, from: 'SHOWN', to: 'HIDDEN' }], comment: COMMENT },
    { changes: [{ ...target, from: 'HIDDEN', to: 'SHOWN' }], comment: undefined },
  ]);
  expect((await h.mediaRow(e1)).complaint_id).toBe(id);
});
