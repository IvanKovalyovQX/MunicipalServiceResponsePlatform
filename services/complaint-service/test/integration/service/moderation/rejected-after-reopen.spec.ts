import { afterAll, beforeAll, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Harness, K, O1, resident, TEXT, type Instance } from '../../harness.ts';
import { CLOSED_WITH, linked, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

test('AC-35 D-11 HIS-07: rejected after a reopening, it leaves the public completely', async () => {
  const { ex1 } = given;
  const [r2, r3] = [resident(), resident()];
  const { id, author, f1, f2 } = await given.shown(given.w());
  expect((await service.subscribe(r2, id)).status).toBe(204);
  const e1 = await h.closed(service, ex1, id, { comment: CLOSED_WITH });
  await h.reopened(service, author, id);
  const lists = async () => [
    (await service.history(O1)).body.items,
    (await service.similar(r2, `?objectId=${O1}&categoryId=${K}`)).body.items,
    (await service.similar(r3, `?objectId=${O1}&categoryId=${K}`)).body.items,
  ];
  // It is in all of them until it is rejected.
  expect((await lists()).map((items) => items.map((it) => it.id))).toEqual([[id], [id], [id]]);
  expect(linked((await service.page(id)).body.earlierEvidence?.[0]?.files ?? [])).toEqual([e1]);
  await h.done(service, ex1, id, 'reject', { reason: 'DUPLICATE', comment: 'x' });

  expect(await lists()).toEqual([[], [], []]);
  const unknown = randomUUID();
  const reads = [
    (it: string) => service.page(it),
    (it: string) => service.subscription(r2, it),
    (it: string) => service.subscription(r3, it),
  ];
  for (const read of reads) {
    const answers = (await Promise.all([read(id), read(unknown)])).map(({ status, body }) => ({
      ...{ status, body: { ...body, correlationId: null } },
    }));
    expect(answers[0]?.status).toBe(404);
    expect(answers[0]).toEqual(answers[1]);
  }
  const [own, card] = [
    (await service.ownPage(author, id)).body,
    (await service.card(ex1, id)).body,
  ];
  for (const { status, description, files, evidence, earlierEvidence } of [own, card]) {
    expect([status, description, linked(files), evidence]).toEqual([
      ...['REJECTED', TEXT, [f1, f2], []],
    ]);
    expect(earlierEvidence).toMatchObject([{ closingComment: CLOSED_WITH }]);
    expect(linked(earlierEvidence[0]?.files ?? [])).toEqual([e1]);
  }
  expect(card.log.map(({ action }) => action)).toEqual([
    ...['submit', 'moderate', 'take', 'close', 'reopen', 'reject'],
  ]);
});
